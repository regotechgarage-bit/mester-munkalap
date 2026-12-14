import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Clock3, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Order = { id: string; number: string; customer: string; asset: string; category: string; status: string; elapsed_seconds: number; manual_minutes: number; hourly_rate: number | null; labor_cost: number | null };
const defaults: Record<string, number> = { "Autószerviz": 14000, "Munkagépszerviz": 22000, "Műanyag javítás": 10000 };
const money = (value: number) => `${Math.round(value).toLocaleString("hu-HU")} Ft`;
export default function ManualWorkTime() {
  const { session } = useSessionContext();
  const [orders, setOrders] = useState<Order[]>([]);
  const [rates, setRates] = useState(defaults);
  const [orderId, setOrderId] = useState("");
  const [extraMinutes, setExtraMinutes] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.user.id) return;
      const { data: membership, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
      if (memberError) { if (active) setError(getAuthErrorMessage(memberError)); return; }
      if (!membership) return;
      const [{ data: rows, error: ordersError }, { data: customRates, error: ratesError }] = await Promise.all([
        supabase.from("work_orders").select("id, number, customer, asset, category, status, elapsed_seconds, manual_minutes, hourly_rate, labor_cost").eq("workshop_id", membership.workshop_id).order("created_at", { ascending: false }),
        supabase.from("workshop_service_rates").select("category, hourly_rate").eq("workshop_id", membership.workshop_id),
      ]);
      if (!active) return;
      if (ordersError || ratesError) { setError(getAuthErrorMessage(ordersError || ratesError)); return; }
      setOrders((rows || []) as Order[]);
      const configured = { ...defaults }; (customRates || []).forEach((row) => { configured[row.category] = Number(row.hourly_rate); }); setRates(configured);
      if (rows?.length) setOrderId(rows[0].id);
    };
    void load(); return () => { active = false; };
  }, [session?.user.id]);
  const order = orders.find((row) => row.id === orderId);
  const hourlyRate = order ? Number(order.hourly_rate || rates[order.category] || rates["Autószerviz"]) : 0;
  const totalMinutes = order ? Math.ceil(order.elapsed_seconds / 60) + order.manual_minutes : 0;
  const totalCost = order ? order.labor_cost ?? (order.elapsed_seconds + order.manual_minutes * 60) / 3600 * hourlyRate : 0;
  const totalTime = useMemo(() => `${Math.floor(totalMinutes / 60)} óra ${totalMinutes % 60} perc`, [totalMinutes]);
  const addTime = async (event: React.FormEvent) => {
    event.preventDefault(); if (!order || !Number(extraMinutes) || !description.trim()) return;
    setSaving(true); setError(""); setSuccess("");
    const nextMinutes = order.manual_minutes + Number(extraMinutes);
    const updates: { manual_minutes: number; labor_cost?: number; hourly_rate?: number } = { manual_minutes: nextMinutes };
    if (order.status === "Elkészült") { updates.hourly_rate = hourlyRate; updates.labor_cost = (order.elapsed_seconds + nextMinutes * 60) / 3600 * hourlyRate; }
    const { error: updateError } = await supabase.from("work_orders").update(updates).eq("id", order.id);
    if (updateError) { setSaving(false); setError(getAuthErrorMessage(updateError)); return; }
    const { error: entryError } = await supabase.from("work_order_manual_time_entries").insert({ work_order_id: order.id, description: description.trim(), minutes: Number(extraMinutes) });
    setSaving(false);
    if (entryError) { setError(getAuthErrorMessage(entryError)); return; }
    setOrders((current) => current.map((item) => item.id === order.id ? { ...item, ...updates } : item));
    setExtraMinutes(""); setDescription(""); setSuccess("A további munkaidő mentve.");
  };
  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-8 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[760px]"><Link to="/" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Munkalapok</Link><div className="mb-7 flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e6f3ef] text-[#0f766e]"><Clock3 size={21}/></div><div><h1 className="text-[28px] font-bold tracking-[-.8px]">Munkaidő és munkadíj</h1><p className="mt-1 text-[12px] text-[#7c8581]">Adj hozzá kézzel rögzített időt az automatikus időmérés mellett.</p></div></div><section className="rounded-[20px] border border-[#e9e9e3] bg-white p-5 md:p-7"><label className="block text-[11px] font-bold text-[#42504b]">Munkalap kiválasztása<select value={orderId} onChange={(event) => { setOrderId(event.target.value); setSuccess(""); }} className="mt-1.5 h-11 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3 text-[12px] outline-none focus:border-[#0f766e]"><option value="">Válassz munkalapot</option>{orders.map((item) => <option key={item.id} value={item.id}>{item.number} · {item.customer} · {item.asset}</option>)}</select></label>{order ? <><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-[#f5f7f3] p-4"><div className="text-[10px] font-semibold text-[#78817e]">Eddigi munkaidő</div><div className="mt-1 text-[15px] font-bold">{totalTime}</div></div><div className="rounded-xl bg-[#e8f3f0] p-4"><div className="text-[10px] font-semibold text-[#68716e]">Becsült munkadíj</div><div className="mt-1 text-[15px] font-bold text-[#0f766e]">{money(totalCost)}</div><div className="mt-1 text-[10px] text-[#68716e]">{money(hourlyRate)} / óra</div></div></div><form onSubmit={addTime} className="mt-6 border-t border-[#efefeb] pt-5"><label className="mb-4 block text-[11px] font-bold text-[#42504b]">Elvégzett munka megnevezése<input required maxLength={300} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Például első fékek cseréje" className="mt-1.5 h-11 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 text-[13px] outline-none focus:border-[#0f766e]"/></label><label className="block text-[11px] font-bold text-[#42504b]">További munkaidő (perc)<input required type="number" min="1" step="1" value={extraMinutes} onChange={(event) => setExtraMinutes(event.target.value)} placeholder="Például 30" className="mt-1.5 h-11 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 text-[13px] outline-none focus:border-[#0f766e]"/></label>{error && <p role="alert" className="mt-3 text-[11px] text-[#984e43]">{error}</p>}{success && <p role="status" className="mt-3 text-[11px] font-semibold text-[#0f766e]">{success}</p>}<button disabled={saving} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0f766e] text-[12px] font-bold text-white hover:bg-[#0b625c] disabled:opacity-60">{saving ? "Mentés…" : <><Plus size={15}/>További idő hozzáadása</>}</button></form></> : <p className="mt-6 text-center text-[12px] text-[#89928f]">{orders.length ? "Válassz egy munkalapot." : "Még nincs munkalap."}</p>}</section></div></main>;
}
