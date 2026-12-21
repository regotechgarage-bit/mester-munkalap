import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CircleAlert, ClipboardCheck, RotateCw, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Status = "unchecked" | "green" | "yellow" | "red";
type ItemDef = { key: string; label: string; category: string; measurementLabel: string; measurementPlaceholder: string };
type Inspection = { item_key: string; item_label: string; label: string; category: string; measurementLabel: string; measurementPlaceholder: string; status: Status; measurement: string; note: string };
const definitions: ItemDef[] = [
  { key: "brake_front", label: "Első fékbetétek", category: "Fékek", measurementLabel: "Vastagság", measurementPlaceholder: "pl. 7 mm" },
  { key: "brake_rear", label: "Hátsó fékbetétek", category: "Fékek", measurementLabel: "Vastagság", measurementPlaceholder: "pl. 5 mm" },
  { key: "tire_front_left", label: "Bal első gumiabroncs", category: "Gumiabroncsok", measurementLabel: "Profilmélység", measurementPlaceholder: "pl. 5,2 mm" },
  { key: "tire_front_right", label: "Jobb első gumiabroncs", category: "Gumiabroncsok", measurementLabel: "Profilmélység", measurementPlaceholder: "pl. 5,0 mm" },
  { key: "tire_rear_left", label: "Bal hátsó gumiabroncs", category: "Gumiabroncsok", measurementLabel: "Profilmélység", measurementPlaceholder: "pl. 4,8 mm" },
  { key: "tire_rear_right", label: "Jobb hátsó gumiabroncs", category: "Gumiabroncsok", measurementLabel: "Profilmélység", measurementPlaceholder: "pl. 4,9 mm" },
  { key: "fluid_engine_oil", label: "Motorolaj", category: "Folyadékszintek", measurementLabel: "Szint / állapot", measurementPlaceholder: "pl. megfelelő" },
  { key: "fluid_coolant", label: "Hűtőfolyadék", category: "Folyadékszintek", measurementLabel: "Szint / állapot", measurementPlaceholder: "pl. min–max között" },
  { key: "fluid_brake", label: "Fékfolyadék", category: "Folyadékszintek", measurementLabel: "Állapot / mérés", measurementPlaceholder: "pl. 2,1 % víztartalom" },
  { key: "fluid_washer", label: "Ablakmosó folyadék", category: "Folyadékszintek", measurementLabel: "Szint", measurementPlaceholder: "pl. feltöltve" },
  { key: "suspension", label: "Futómű és lengéscsillapítók", category: "Futómű és kormányzás", measurementLabel: "Állapot", measurementPlaceholder: "pl. kopogás nem hallható" },
  { key: "steering", label: "Kormányzás és gömbfejek", category: "Futómű és kormányzás", measurementLabel: "Állapot", measurementPlaceholder: "pl. holtjáték nincs" },
];
const emptyItems = (): Inspection[] => definitions.map((item) => ({ item_key: item.key, item_label: item.label, label: item.label, category: item.category, measurementLabel: item.measurementLabel, measurementPlaceholder: item.measurementPlaceholder, status: "unchecked", measurement: "", note: "" }));
const statusOptions: { value: Exclude<Status, "unchecked">; label: string; active: string; idle: string }[] = [
  { value: "green", label: "Rendben", active: "border-[#16865f] bg-[#e6f5ee] text-[#116344]", idle: "border-[#dfe8e2] text-[#61736a] hover:bg-[#f4faf6]" },
  { value: "yellow", label: "Hamarosan", active: "border-[#c78420] bg-[#fff4dd] text-[#885610]", idle: "border-[#ece5d7] text-[#7d704f] hover:bg-[#fffbf2]" },
  { value: "red", label: "Azonnali", active: "border-[#cc554e] bg-[#fff0ee] text-[#993c36]", idle: "border-[#f0dfdd] text-[#875a57] hover:bg-[#fff8f7]" },
];

export default function VhcChecklist({ workOrderId, workshopId, workOrderNumber }: { workOrderId: string; workshopId: string; workOrderNumber: string }) {
  const [items, setItems] = useState<Inspection[]>(emptyItems);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase.from("work_order_vhc_items").select("item_key, item_label, category, status, measurement, note").eq("work_order_id", workOrderId).eq("workshop_id", workshopId);
    if (loadError) setError(getAuthErrorMessage(loadError));
    else {
      const saved = new Map((data || []).map((row) => [row.item_key, row]));
      setItems(definitions.map((definition) => {
        const row = saved.get(definition.key);
        return { item_key: definition.key, item_label: definition.label, label: definition.label, category: definition.category, measurementLabel: definition.measurementLabel, measurementPlaceholder: definition.measurementPlaceholder, status: (row?.status || "unchecked") as Status, measurement: row?.measurement || "", note: row?.note || "" };
      }));
      setError("");
    }
    setLoading(false);
  }, [workOrderId, workshopId]);
  useEffect(() => { void load(); }, [load]);
  const updateItem = (key: string, patch: Partial<Inspection>) => setItems((current) => current.map((item) => item.item_key === key ? { ...item, ...patch } : item));
  const save = async () => {
    setSaving(true); setError(""); setNotice("");
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setSaving(false); setError("A mentéshez jelentkezz be újra."); return; }
    const rows = items.map((item) => ({ workshop_id: workshopId, work_order_id: workOrderId, item_key: item.item_key, item_label: item.label, category: item.category, status: item.status, measurement: item.measurement.trim() || null, note: item.note.trim() || null, updated_by: userData.user.id, updated_at: new Date().toISOString() }));
    const { error: saveError } = await supabase.from("work_order_vhc_items").upsert(rows, { onConflict: "work_order_id,item_key" });
    setSaving(false);
    if (saveError) setError(getAuthErrorMessage(saveError)); else setNotice("Az állapotfelmérés elmentve.");
  };
  const counts = useMemo(() => ({ green: items.filter((item) => item.status === "green").length, yellow: items.filter((item) => item.status === "yellow").length, red: items.filter((item) => item.status === "red").length, unchecked: items.filter((item) => item.status === "unchecked").length }), [items]);
  const groups = [...new Set(definitions.map((item) => item.category))];

  return <section className="mt-6 overflow-hidden rounded-[20px] border border-[#e9e9e3] bg-white shadow-[0_2px_8px_rgba(35,47,43,.025)]"><div className="border-b border-[#efefeb] px-5 py-5 sm:px-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.3px] text-[#0f766e]"><ClipboardCheck size={14}/> Vehicle Health Check · {workOrderNumber}</div><h2 className="text-[19px] font-bold">Digitális állapotfelmérés</h2><p className="mt-1 text-[11px] text-[#7c8581]">Mérési értékek és megjegyzések rögzítése tételenként.</p></div><button type="button" onClick={() => void load()} disabled={loading || saving} className="flex h-9 items-center gap-2 rounded-xl border border-[#e6e8e2] px-3 text-[10px] font-bold text-[#68716e]"><RotateCw size={13}/>Frissítés</button></div><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"><Count label="Rendben" value={counts.green} color="green"/><Count label="Hamarosan" value={counts.yellow} color="yellow"/><Count label="Azonnali" value={counts.red} color="red"/><Count label="Nincs ellenőrizve" value={counts.unchecked} color="gray"/></div></div>
    {error && <div role="alert" className="mx-5 mt-4 rounded-xl border border-[#efcdc6] bg-[#fff4f1] px-4 py-3 text-[11px] text-[#984e43] sm:mx-6">{error}</div>}{notice && <div role="status" className="mx-5 mt-4 rounded-xl border border-[#cfe3da] bg-[#f1f8f5] px-4 py-3 text-[11px] font-semibold text-[#13766d] sm:mx-6">{notice}</div>}
    {loading ? <div className="px-6 py-10 text-center text-[12px] text-[#89928f]">Állapotfelmérés betöltése…</div> : <div className="px-4 sm:px-6">{groups.map((category) => <section key={category} className="border-b border-[#efefeb] py-4 last:border-b-0"><h3 className="mb-3 text-[12px] font-bold">{category}</h3><div className="space-y-3">{items.filter((item) => item.category === category).map((item) => <article key={item.item_key} className="rounded-2xl border border-[#edf0ec] bg-[#fcfdfb] p-3 sm:p-4"><div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between"><div className="min-w-0 flex-1"><div className="text-[12px] font-bold">{item.label}</div><div className="mt-2 grid gap-2 sm:grid-cols-2"><label className="text-[9px] font-semibold text-[#7c8581]">{item.measurementLabel}<input value={item.measurement} onChange={(event) => updateItem(item.item_key, { measurement: event.target.value })} placeholder={item.measurementPlaceholder} className="mt-1 block h-9 w-full rounded-lg border border-[#e6e8e2] bg-white px-2.5 text-[11px] text-[#263431] outline-none focus:border-[#0f766e]"/></label><label className="text-[9px] font-semibold text-[#7c8581]">Megjegyzés<input value={item.note} onChange={(event) => updateItem(item.item_key, { note: event.target.value })} placeholder="Szerelői megjegyzés" className="mt-1 block h-9 w-full rounded-lg border border-[#e6e8e2] bg-white px-2.5 text-[11px] text-[#263431] outline-none focus:border-[#0f766e]"/></label></div></div><div role="group" aria-label={`${item.label} állapota`} className="flex shrink-0 gap-1.5">{statusOptions.map((option) => <button key={option.value} type="button" aria-pressed={item.status === option.value} onClick={() => updateItem(item.item_key, { status: option.value })} className={`flex h-9 items-center gap-1 rounded-lg border px-2.5 text-[9px] font-bold transition ${item.status === option.value ? option.active : option.idle}`}>{item.status === option.value ? <Check size={12}/> : null}{option.label}</button>)}</div></div></article>)}</div></section>)}</div>}
    <div className="flex flex-col gap-3 border-t border-[#efefeb] bg-[#fbfbf9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><p className="text-[10px] text-[#89928f]"><CircleAlert size={12} className="mr-1 inline"/>Az állapotokat a mért értékek és szakmai megítélés alapján jelöld.</p><button type="button" onClick={() => void save()} disabled={saving || loading} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 text-[11px] font-bold text-white disabled:opacity-60"><Save size={14}/>{saving ? "Mentés…" : "Állapotfelmérés mentése"}</button></div>
  </section>;
}
function Count({ label, value, color }: { label: string; value: number; color: string }) {
  const styles: Record<string, string> = { green: "bg-[#e6f5ee] text-[#116344]", yellow: "bg-[#fff4dd] text-[#885610]", red: "bg-[#fff0ee] text-[#993c36]", gray: "bg-[#f1f3f1] text-[#68716e]" };
  return <div className={`rounded-xl px-3 py-2 ${styles[color]}`}><div className="text-[16px] font-extrabold">{value}</div><div className="text-[9px] font-semibold">{label}</div></div>;
}
