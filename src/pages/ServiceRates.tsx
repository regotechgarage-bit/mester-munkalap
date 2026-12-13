import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Coins, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

const defaults: Record<string, number> = { "Autószerviz": 14000, "Munkagépszerviz": 22000, "Műanyag javítás": 10000 };
const categories = Object.keys(defaults);
const field = "mt-1.5 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 py-3 text-[13px] outline-none focus:border-[#0f766e]";
export default function ServiceRates() {
  const { session } = useSessionContext();
  const [workshopId, setWorkshopId] = useState("");
  const [rates, setRates] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.user.id) return;
      const { data: membership, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
      if (memberError) { if (active) setError(getAuthErrorMessage(memberError)); return; }
      if (!membership) return;
      if (active) setWorkshopId(membership.workshop_id);
      const { data, error: rateError } = await supabase.from("workshop_service_rates").select("category, hourly_rate").eq("workshop_id", membership.workshop_id);
      if (!active) return;
      if (rateError) { setError(getAuthErrorMessage(rateError)); return; }
      const values = { ...defaults };
      (data || []).forEach((row) => { values[row.category] = Number(row.hourly_rate); });
      setRates(Object.fromEntries(categories.map((category) => [category, String(values[category])])));
    };
    void load(); return () => { active = false; };
  }, [session?.user.id]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!workshopId) return;
    setSaving(true); setError(""); setSaved(false);
    const rows = categories.map((category) => ({ workshop_id: workshopId, category, hourly_rate: Number(rates[category]) }));
    const { error: saveError } = await supabase.from("workshop_service_rates").upsert(rows, { onConflict: "workshop_id,category" });
    setSaving(false);
    if (saveError) { setError(getAuthErrorMessage(saveError)); return; }
    setSaved(true);
  };
  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-8 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[760px]"><Link to="/" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Munkalapok</Link><div className="mb-7 flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e6f3ef] text-[#0f766e]"><Coins size={21}/></div><div><h1 className="text-[28px] font-bold tracking-[-.8px]">Óradíjak</h1><p className="mt-1 text-[12px] text-[#7c8581]">A beállított díj új munkák indításakor lép érvénybe.</p></div></div><form onSubmit={save} className="rounded-[20px] border border-[#e9e9e3] bg-white p-5 md:p-7"><div className="grid gap-5">{categories.map((category) => <label key={category} className="text-[12px] font-bold text-[#42504b]">{category}<div className="relative"><input required type="number" min="0" step="100" value={rates[category] || ""} onChange={(event) => setRates({ ...rates, [category]: event.target.value })} className={`${field} pr-14`} placeholder={String(defaults[category])}/><span className="absolute right-4 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-[#78817e]">Ft/óra</span></div></label>)}</div>{error && <p role="alert" className="mt-4 rounded-xl bg-[#fff4f1] px-3 py-2.5 text-[11px] text-[#984e43]">{error}</p>}{saved && <p role="status" className="mt-4 text-[11px] font-semibold text-[#0f766e]">Az óradíjak mentve.</p>}<button disabled={saving || !workshopId} className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0f766e] text-[12px] font-bold text-white hover:bg-[#0b625c] disabled:opacity-60"><Save size={15}/>{saving ? "Mentés…" : "Óradíjak mentése"}</button></form><p className="mt-4 rounded-xl bg-[#eef2ec] p-4 text-[11px] leading-relaxed text-[#68716e]">A már futó vagy lezárt munkalapok óradíját nem módosítja. Az új óradíj a következő indításkor kerül a munkalapra.</p></div></main>;
}
