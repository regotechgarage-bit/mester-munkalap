import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Download, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Order = { id: string; number: string; customer: string; asset: string; category: string; date: string; plate: string | null; labor_cost: number | null; hourly_rate: number | null; elapsed_seconds: number; manual_minutes: number };
type Part = { work_order_id: string; quantity: number; unit_price: number; markup_percent: number };
type SummaryOrder = Order & { parts_total: number; parts_profit: number; labor_total: number; grand_total: number };
const money = (value: number) => `${Math.round(value).toLocaleString("hu-HU")} Ft`;
const csvCell = (value: string | number) => {
  const text = String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};
const decimal = (value: number) => value.toFixed(2).replace(".", ",");

export default function CompletedWorkOrders() {
  const { session } = useSessionContext();
  const [orders, setOrders] = useState<SummaryOrder[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.user.id) return;
      const { data: membership, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
      if (memberError) { if (active) { setError(getAuthErrorMessage(memberError)); setLoading(false); } return; }
      if (!membership) { if (active) setLoading(false); return; }
      const { data, error: orderError } = await supabase.from("work_orders").select("id, number, customer, asset, category, date, plate, labor_cost, hourly_rate, elapsed_seconds, manual_minutes").eq("workshop_id", membership.workshop_id).eq("status", "Elkészült").order("created_at", { ascending: false });
      if (orderError) { if (active) { setError(getAuthErrorMessage(orderError)); setLoading(false); } return; }
      const rows = data || [];
      const { data: partRows, error: partsError } = rows.length ? await supabase.from("work_order_parts").select("work_order_id, quantity, unit_price, markup_percent").in("work_order_id", rows.map((row) => row.id)) : { data: [], error: null };
      if (!active) return;
      if (partsError) setError(getAuthErrorMessage(partsError));
      const partTotals = new Map<string, { total: number; profit: number }>();
      ((partRows || []) as Part[]).forEach((part) => {
        const sellTotal = Number(part.quantity) * Number(part.unit_price) * (1 + Number(part.markup_percent || 0) / 100);
        const current = partTotals.get(part.work_order_id) || { total: 0, profit: 0 };
        partTotals.set(part.work_order_id, { total: current.total + sellTotal, profit: current.profit + sellTotal - Number(part.quantity) * Number(part.unit_price) });
      });
      setOrders(rows.map((row) => {
        const rate = Number(row.hourly_rate || 0);
        const labor = row.labor_cost === null ? (Number(row.elapsed_seconds) + Number(row.manual_minutes || 0) * 60) / 3600 * rate : Number(row.labor_cost);
        const partTotalsForOrder = partTotals.get(row.id) || { total: 0, profit: 0 };
        return { ...row, labor_total: labor, parts_total: partTotalsForOrder.total, parts_profit: partTotalsForOrder.profit, grand_total: labor + partTotalsForOrder.total };
      }));
      setLoading(false);
    };
    void load(); return () => { active = false; };
  }, [session?.user.id]);

  const totals = useMemo(() => orders.reduce((sum, order) => ({ labor: sum.labor + order.labor_total, parts: sum.parts + order.parts_total, profit: sum.profit + order.parts_profit, grand: sum.grand + order.grand_total }), { labor: 0, parts: 0, profit: 0, grand: 0 }), [orders]);
  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ["Munkalap", "Dátum", "Ügyfél", "Jármű / berendezés", "Rendszám", "Szerviztípus", "Óradíj (Ft/óra)", "Munkaidő (óra)", "Munkadíj (Ft)", "Alkatrészek eladási ára (Ft)", "Alkatrészprofit (Ft)", "Összesen (Ft)"],
      ...orders.map((order) => [order.number, order.date, order.customer, order.asset, order.plate || "", order.category, decimal(Number(order.hourly_rate || 0)), decimal((Number(order.elapsed_seconds) + Number(order.manual_minutes || 0) * 60) / 3600), decimal(order.labor_total), decimal(order.parts_total), decimal(order.parts_profit), decimal(order.grand_total)]),
      ["ÖSSZESEN", "", "", "", "", "", "", "", decimal(totals.labor), decimal(totals.parts), decimal(totals.profit), decimal(totals.grand)],
    ];
    const csv = `sep=;\r\n${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}`;
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `lezart-munkalapok-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };

  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-8 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[1100px]"><Link to="/" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Munkalapok</Link><div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e6f3ef] text-[#0f766e]"><ClipboardCheck size={21}/></div><div><h1 className="text-[28px] font-bold tracking-[-.8px]">Lezárt munkalapok</h1><p className="mt-1 text-[12px] text-[#7c8581]">Munkadíj, alkatrészek, profit és végösszeg munkalaponként.</p></div></div><button onClick={exportCsv} disabled={!orders.length} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 text-[11px] font-bold text-white hover:bg-[#0b625c] disabled:opacity-50"><Download size={15}/> Excel-export (CSV)</button></div>{error && <div role="alert" className="mb-4 rounded-xl bg-[#fff4f1] p-3 text-[12px] text-[#984e43]">{error}</div>}<div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Summary label="Munkadíjak összesen" value={totals.labor}/><Summary label="Alkatrészek eladási ára" value={totals.parts}/><Summary label="Alkatrészprofit" value={totals.profit}/><Summary label="Végösszeg" value={totals.grand} emphasis/></div><div className="overflow-hidden rounded-[20px] border border-[#e9e9e3] bg-white">{orders.map((order) => <div key={order.id} className="flex flex-col justify-between gap-4 border-b border-[#efefeb] p-5 last:border-0 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><div className="text-[10px] font-bold uppercase tracking-[1px] text-[#0f766e]">{order.number} · {order.date}</div><h2 className="mt-1 text-[14px] font-bold">{order.customer}</h2><p className="mt-1 text-[11px] text-[#7b8580]">{order.asset}{order.plate ? ` · ${order.plate}` : ""} · {order.category}</p><div className="mt-3 grid grid-cols-2 gap-2 text-[10px] sm:max-w-[680px] sm:grid-cols-3 xl:grid-cols-5"><Cost label="Óradíj" value={`${money(Number(order.hourly_rate || 0))} / óra`}/><Cost label="Munkadíj" value={money(order.labor_total)}/><Cost label="Alkatrészek eladási ára" value={money(order.parts_total)}/><Cost label="Alkatrészprofit" value={money(order.parts_profit)}/><Cost label="Munkalap összesen" value={money(order.grand_total)} strong/></div></div><Link to={`/work-orders/${order.id}/pdf`} className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#dce8e2] px-4 text-[11px] font-bold text-[#0f766e] hover:bg-[#f2f8f5]"><FileText size={15}/> PDF megtekintése</Link></div>)}{loading && <div className="px-5 py-12 text-center text-[12px] text-[#89928f]">Betöltés…</div>}{orders.length === 0 && !loading && !error && <div className="px-5 py-14 text-center"><FileText className="mx-auto mb-3 text-[#a2aaa5]"/><p className="text-[13px] font-bold">Még nincs lezárt munkalap</p><p className="mt-1 text-[11px] text-[#89928f]">A lezárt munkák itt jelennek meg.</p></div>}</div><p className="mt-3 text-[10px] text-[#89928f]">Az export Excelben megnyitható CSV-fájl, munkalaponkénti bontással és összesítő sorral.</p></div></main>;
}
function Summary({ label, value, emphasis = false }: { label: string; value: number; emphasis?: boolean }) { return <div className={`rounded-[18px] border p-4 ${emphasis ? "border-[#b8d5cc] bg-[#e8f3f0]" : "border-[#e9e9e3] bg-white"}`}><div className="text-[10px] font-semibold text-[#78817e]">{label}</div><div className={`mt-2 text-[20px] font-extrabold ${emphasis ? "text-[#0f766e]" : "text-[#263431]"}`}>{money(value)}</div></div>; }
function Cost({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) { return <div className="rounded-lg bg-[#f7f8f5] px-2.5 py-2"><div className="text-[#89928f]">{label}</div><div className={`mt-0.5 ${strong ? "font-extrabold text-[#0f766e]" : "font-bold text-[#43504b]"}`}>{value}</div></div>; }
