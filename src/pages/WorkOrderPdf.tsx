import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Order = { id: string; workshop_id: string; number: string; customer: string; asset: string; category: string; issue: string; date: string; technician: string; plate: string | null; make_model: string | null; vin: string | null; year: string | null; elapsed_seconds: number; manual_minutes: number; hourly_rate: number | null; labor_cost: number | null; registration_photo: string | null };
type Part = { id: string; name: string; part_number: string | null; quantity: number; unit_price: number; markup_percent: number };
type Photo = { id: string; url: string };
type ManualTimeEntry = { id: string; description: string; minutes: number };
const money = (value: number) => `${Math.round(value).toLocaleString("hu-HU")} Ft`;
const duration = (seconds: number) => `${Math.floor(seconds / 3600)} óra ${Math.floor((seconds % 3600) / 60)} perc`;
const sellUnitPrice = (part: Part) => Number(part.unit_price) * (1 + Number(part.markup_percent || 0) / 100);

export default function WorkOrderPdf() {
  const { id = "" } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [parts, setParts] = useState<Part[]>([]);
  const [manualEntries, setManualEntries] = useState<ManualTimeEntry[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [workshopName, setWorkshopName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data: row, error: orderError } = await supabase.from("work_orders").select("*").eq("id", id).eq("status", "Elkészült").maybeSingle();
      if (orderError || !row) { if (active) { setError(orderError ? getAuthErrorMessage(orderError) : "A lezárt munkalap nem található."); setLoading(false); } return; }
      const [workshopResult, partsResult, photosResult, manualEntriesResult] = await Promise.all([
        supabase.from("workshops").select("name").eq("id", row.workshop_id).maybeSingle(),
        supabase.from("work_order_parts").select("id, name, part_number, quantity, unit_price, markup_percent").eq("work_order_id", id).order("created_at"),
        supabase.from("work_order_photos").select("id, storage_path").eq("work_order_id", id).order("created_at"),
        supabase.from("work_order_manual_time_entries").select("id, description, minutes").eq("work_order_id", id).order("created_at"),
      ]);
      if (!active) return;
      if (partsResult.error || photosResult.error || manualEntriesResult.error) setError(getAuthErrorMessage(partsResult.error || photosResult.error || manualEntriesResult.error));
      setOrder({ ...row, elapsed_seconds: row.elapsed_seconds + (row.manual_minutes || 0) * 60 } as Order);
      setWorkshopName(workshopResult.data?.name || "Műhely");
      setParts((partsResult.data || []) as Part[]);
      setManualEntries((manualEntriesResult.data || []) as ManualTimeEntry[]);
      const signed = await Promise.all((photosResult.data || []).map(async (photo) => {
        const { data } = await supabase.storage.from("work-order-photos").createSignedUrl(photo.storage_path, 3600);
        return { id: photo.id, url: data?.signedUrl || "" };
      }));
      if (active) { setPhotos(signed.filter((photo) => photo.url)); setLoading(false); }
    };
    void load(); return () => { active = false; };
  }, [id]);
  const partsTotal = parts.reduce((sum, part) => sum + Number(part.quantity) * sellUnitPrice(part), 0);
  const grandTotal = partsTotal + Number(order?.labor_cost || 0);
  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f7f7f4] text-sm text-[#52615b]">Munkalap betöltése…</main>;
  if (error || !order) return <main className="grid min-h-screen place-items-center bg-[#f7f7f4] p-5 text-sm text-[#984e43]">{error || "A munkalap nem található."}</main>;
  return <main className="min-h-screen bg-[#f1f3ef] px-4 py-6 text-[#202b2a] print:bg-white print:p-0">
    <style>{`@media print{ @page{size:A4;margin:16mm} .print-hide{display:none!important} .pdf-paper{width:100%!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important} body{background:white!important} }`}</style>
    <div className="print-hide mx-auto mb-4 flex max-w-[850px] items-center justify-between"><Link to="/completed-work-orders" className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Lezárt munkalapok</Link><button onClick={() => window.print()} className="flex h-10 items-center gap-2 rounded-xl bg-[#0f766e] px-4 text-[12px] font-bold text-white hover:bg-[#0b625c]"><Download size={15}/> PDF letöltése / nyomtatás</button></div>
    <article className="pdf-paper mx-auto max-w-[850px] rounded-[18px] border border-[#e4e8e1] bg-white p-7 shadow-sm md:p-12">
      <header className="flex items-start justify-between gap-5 border-b-2 border-[#0f766e] pb-6"><div className="flex items-center gap-4"><img src="/regotech-logo.jpeg" alt="RegoTech Garage" className="h-16 w-16 rounded-xl object-cover"/><div><div className="text-[12px] font-bold uppercase tracking-[1.4px] text-[#0f766e]">{workshopName}</div><h1 className="mt-1 text-[24px] font-extrabold tracking-[-.7px]">Munkalap</h1></div></div><div className="text-right"><div className="text-[11px] font-bold uppercase tracking-[1px] text-[#77827d]">Azonosító</div><div className="mt-1 text-[18px] font-extrabold">{order.number}</div><div className="mt-2 text-[11px] text-[#68716e]">Lezárva: {order.date}</div><div className="mt-1 rounded-full bg-[#e2f2ef] px-3 py-1 text-[10px] font-bold text-[#13766d]">Elkészült</div></div></header>
      <section className="mt-7 grid gap-6 sm:grid-cols-2"><div><h2 className="mb-3 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Ügyfél</h2><p className="text-[14px] font-bold">{order.customer}</p></div><div><h2 className="mb-3 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Jármű / berendezés</h2><p className="text-[13px] font-bold">{order.asset}</p><p className="mt-1 text-[11px] leading-relaxed text-[#56635e]">{[order.plate && `Rendszám: ${order.plate}`, order.make_model && `Márka / típus: ${order.make_model}`, order.vin && `Alvázszám: ${order.vin}`, order.year && `Évjárat: ${order.year}`].filter(Boolean).join(" · ") || "—"}</p></div><div><h2 className="mb-2 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Szerviztípus</h2><p className="text-[12px]">{order.category}</p></div><div><h2 className="mb-2 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Felelős technikus</h2><p className="text-[12px]">{order.technician}</p></div></section>
      <section className="mt-7"><h2 className="mb-2 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Hiba / elvégzett munka</h2><p className="whitespace-pre-wrap rounded-xl bg-[#f7f8f5] p-4 text-[12px] leading-relaxed">{order.issue}</p>{manualEntries.length > 0 && <div className="mt-3 rounded-xl border border-[#e5ebe5] p-4"><h3 className="mb-2 text-[10px] font-bold uppercase tracking-[1px] text-[#68716e]">Kézzel rögzített többletmunka</h3><ul className="space-y-2">{manualEntries.map((entry) => <li key={entry.id} className="flex justify-between gap-4 text-[11px]"><span>{entry.description}</span><span className="shrink-0 font-semibold">{entry.minutes} perc</span></li>)}</ul></div>}</section>
      {parts.length > 0 && <section className="mt-7"><h2 className="mb-3 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Felhasznált alkatrészek</h2><table className="w-full border-collapse text-left text-[11px]"><thead><tr className="border-b border-[#dfe5df] text-[#68716e]"><th className="py-2">Megnevezés</th><th className="py-2 text-right">Mennyiség</th><th className="py-2 text-right">Eladási egységár</th><th className="py-2 text-right">Összesen</th></tr></thead><tbody>{parts.map((part) => <tr key={part.id} className="border-b border-[#eef0ec]"><td className="py-2.5 font-semibold">{part.name}</td><td className="py-2.5 text-right">{part.quantity}</td><td className="py-2.5 text-right">{money(sellUnitPrice(part))}</td><td className="py-2.5 text-right font-semibold">{money(Number(part.quantity) * sellUnitPrice(part))}</td></tr>)}</tbody><tfoot><tr><td colSpan={3} className="pt-3 text-right font-bold">Alkatrészek összesen</td><td className="pt-3 text-right font-extrabold">{money(partsTotal)}</td></tr></tfoot></table></section>}
      <section className="mt-7 grid gap-4 rounded-xl bg-[#f7f8f5] p-4 sm:grid-cols-3"><div><div className="text-[10px] font-semibold text-[#77827d]">Munkaidő</div><div className="mt-1 text-[12px] font-bold">{duration(order.elapsed_seconds || 0)}</div></div><div><div className="text-[10px] font-semibold text-[#77827d]">Óradíj</div><div className="mt-1 text-[12px] font-bold">{money(Number(order.hourly_rate || 0))} / óra</div></div><div><div className="text-[10px] font-semibold text-[#77827d]">Munkadíj</div><div className="mt-1 text-[14px] font-extrabold text-[#0f766e]">{money(Number(order.labor_cost || 0))}</div></div></section>
      <section className="mt-4 flex items-center justify-between rounded-xl border border-[#b8d5cc] bg-[#e8f3f0] p-4"><span className="text-[13px] font-extrabold">Munkalap végösszege</span><span className="text-[17px] font-extrabold text-[#0f766e]">{money(grandTotal)}</span></section>
      {photos.length > 0 && <section className="mt-7"><h2 className="mb-3 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Munkafotók</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{photos.map((photo) => <img key={photo.id} src={photo.url} alt="Munkalaphoz csatolt fotó" className="w-full rounded-lg object-cover"/>)}</div></section>}
      {order.registration_photo && <section className="mt-7"><h2 className="mb-3 text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Forgalmi engedély</h2><img src={order.registration_photo} alt="Forgalmi engedély fotója" className="max-h-64 max-w-full rounded-lg object-contain"/></section>}
      <footer className="mt-12 grid grid-cols-2 gap-12 pt-5 text-center text-[10px] text-[#68716e]"><div className="border-t border-[#aeb7af] pt-2">Ügyfél aláírása</div><div className="border-t border-[#aeb7af] pt-2">Szerviz / technikus aláírása</div></footer><p className="mt-8 text-center text-[9px] text-[#89928f]">A munkalap a RegoTech Garage szervizkezelőben készült.</p>
    </article>
  </main>;
}
