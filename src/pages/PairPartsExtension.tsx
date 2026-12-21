import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Copy, KeyRound, RefreshCw } from "lucide-react";
import { useSessionContext } from "@/components/SessionContextProvider";
import { supabase } from "@/integrations/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Order = { id: string; number: string; customer: string; asset: string };
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const digest = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));

export default function PairPartsExtension() {
  const { session } = useSessionContext();
  const [workshopId, setWorkshopId] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const { data: member, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
    if (memberError || !member) { setMessage(memberError ? getAuthErrorMessage(memberError) : "Nem található műhelytagság."); return; }
    setWorkshopId(member.workshop_id);
    const { data, error } = await supabase.from("work_orders_team").select("id, number, customer, asset").eq("workshop_id", member.workshop_id).order("created_at", { ascending: false });
    if (error) setMessage(getAuthErrorMessage(error)); else { setOrders((data || []) as Order[]); if (data?.length) setOrderId(data[0].id); }
  }, [session?.user.id]);
  useEffect(() => { void load(); }, [load]);
  const createCode = async () => {
    if (!workshopId || !session?.user.id || !orderId) return;
    setBusy(true); setMessage("");
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    const pairingCode = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
    const expires = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const { error } = await supabase.from("parts_extension_pairings").insert({ user_id: session.user.id, workshop_id: workshopId, code_hash: await digest(pairingCode), expires_at: expires });
    setBusy(false);
    if (error) setMessage(getAuthErrorMessage(error)); else setCode(pairingCode);
  };
  const copy = async (text: string) => { await navigator.clipboard.writeText(text); setMessage("Vágólapra másolva."); };
  const order = orders.find((item) => item.id === orderId);
  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-7 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[760px]"><Link to="/work-order-assets" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Fotók és alkatrészek</Link><div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.4px] text-[#0f766e]"><KeyRound size={15}/>Chrome-bővítmény</div><h1 className="text-[29px] font-bold tracking-[-1px]">Bárdi alkatrészimport</h1><p className="mt-2 text-[12px] leading-relaxed text-[#68716e]">Párosítsd a bővítményt egyszer használható kóddal, majd add meg a célmunkalapot a bővítményben. A kód 5 perc után lejár.</p><section className="mt-6 rounded-[20px] border border-[#e9e9e3] bg-white p-5 sm:p-7"><label className="block text-[11px] font-semibold text-[#58625e]">Cél munkalap<select value={orderId} onChange={(event) => { setOrderId(event.target.value); setCode(""); }} className="mt-1.5 h-11 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3 text-[12px]">{orders.map((item) => <option key={item.id} value={item.id}>{item.number} · {item.customer} · {item.asset}</option>)}</select></label>{order && <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#f5f7f3] p-3"><div className="min-w-0"><div className="text-[9px] font-bold uppercase tracking-wide text-[#89928f]">Munkalap azonosító</div><div className="mt-1 truncate font-mono text-[10px]">{order.id}</div></div><button onClick={() => void copy(order.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-white text-[#0f766e]" aria-label="Munkalap azonosító másolása"><Copy size={14}/></button></div>}<button disabled={busy || !orderId} onClick={() => void createCode()} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0f766e] text-[12px] font-bold text-white disabled:opacity-60"><RefreshCw size={15}/>{busy ? "Kód létrehozása…" : "Egyszer használatos kód létrehozása"}</button>{code && <div className="mt-4 rounded-2xl border border-[#b8d5cc] bg-[#f5faf8] p-4 text-center"><div className="text-[10px] font-bold uppercase tracking-wider text-[#0f766e]">Írd be a Chrome-bővítménybe</div><div className="my-2 font-mono text-2xl font-extrabold tracking-[5px] text-[#145b54]">{code}</div><div className="text-[10px] text-[#68716e]">Ezt a kódot csak egyszer lehet felhasználni.</div></div>}{message && <p role="status" className="mt-3 text-[11px] text-[#0f766e]">{message}</p>}</section><section className="mt-5 rounded-[18px] border border-[#e9e9e3] bg-white p-5 text-[11px] leading-relaxed text-[#68716e]"><h2 className="mb-2 font-bold text-[#263431]">Használat</h2><ol className="list-inside list-decimal space-y-1"><li>A bővítményben írd be a párosító kódot, majd párosíts.</li><li>Mentsd le a webshop kosarát CSV-ként; a fejléc mezői: name, partNumber, quantity, unitPrice, sellPrice.</li><li>Válaszd ki a CSV-t a bővítményben. Az átvett árak a munkalap alkatrészei közé kerülnek.</li></ol><p className="mt-3">A Bárdi webáruház DOM-alapú automatikus kosárkiolvasása weboldal-verziófüggő; ebben a kiadásban CSV-átvitel áll rendelkezésre.</p></section></div></main>;
}
