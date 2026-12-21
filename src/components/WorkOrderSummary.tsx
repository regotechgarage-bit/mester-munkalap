import { useEffect, useState } from "react";
import { Clock3, Package, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";

type Summary = { number: string; seconds: number; startedAt: string | null; manualMinutes: number; partCount: number; partsTotal: number; laborTotal: number | null; owner: boolean };
const money = (value: number) => `${Math.round(value).toLocaleString("hu-HU")} Ft`;
const duration = (seconds: number) => `${Math.floor(seconds / 3600).toString().padStart(2, "0")}:${Math.floor((seconds % 3600) / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

export default function WorkOrderSummary() {
  const { session } = useSessionContext();
  const [orderId, setOrderId] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const selectOrder = (event: Event) => setOrderId((event as CustomEvent<string>).detail);
    window.addEventListener("work-order-selected", selectOrder);
    return () => window.removeEventListener("work-order-selected", selectOrder);
  }, []);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.user.id || !orderId) { setSummary(null); return; }
      const { data: membership } = await supabase.from("workshop_members").select("workshop_id, role").eq("user_id", session.user.id).maybeSingle();
      if (!membership) return;
      const owner = membership.role === "owner";
      const { data: order } = await supabase.from(owner ? "work_orders" : "work_orders_team").select("number, elapsed_seconds, started_at, manual_minutes, hourly_rate").eq("id", orderId).eq("workshop_id", membership.workshop_id).maybeSingle();
      if (!order) { if (active) setSummary(null); return; }
      const { data: parts } = await supabase.from("work_order_parts").select(owner ? "quantity, unit_price, markup_percent" : "id").eq("work_order_id", orderId);
      if (!active) return;
      const partRows = parts || [];
      const partsTotal = owner ? partRows.reduce((total, part) => total + Number(part.quantity) * Number(part.unit_price) * (1 + Number(part.markup_percent) / 100), 0) : 0;
      const seconds = Number(order.elapsed_seconds || 0) + Number(order.manual_minutes || 0) * 60;
      const laborTotal = owner ? seconds / 3600 * Number(order.hourly_rate || 0) : null;
      setSummary({ number: order.number, seconds, startedAt: order.started_at, manualMinutes: Number(order.manual_minutes || 0), partCount: partRows.length, partsTotal, laborTotal, owner });
    };
    void load();
    const refresh = window.setInterval(() => { void load(); }, 5000);
    return () => { active = false; window.clearInterval(refresh); };
  }, [session?.user.id, orderId]);
  if (!summary) return null;
  const liveSeconds = summary.seconds + (summary.startedAt ? Math.max(0, Math.floor((now - new Date(summary.startedAt).getTime()) / 1000)) : 0);
  return <aside className="fixed bottom-4 left-4 z-40 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-[#dce8e2] bg-white/95 p-4 text-[#202b2a] shadow-xl backdrop-blur sm:bottom-6 sm:left-[270px]"><div className="flex items-start justify-between"><div><div className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Munkalap összesítő · {summary.number}</div><p className="mt-1 text-[10px] text-[#78817e]">A munkalap lezárása nélkül</p></div><button onClick={() => { setOrderId(""); setSummary(null); }} aria-label="Összesítő bezárása" className="rounded-lg p-1.5 text-[#78817e] hover:bg-[#f1f4ef]"><X size={15}/></button></div><div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-xl bg-[#f4f7f4] p-3"><div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#68716e]"><Clock3 size={13} className="text-[#0f766e]"/> Munkaidő</div><div className="mt-1 text-[14px] font-extrabold">{duration(liveSeconds)}</div>{summary.owner && <div className="mt-1 text-[10px] text-[#68716e]">Díj: {money(summary.laborTotal || 0)}</div>}</div><div className="rounded-xl bg-[#f4f7f4] p-3"><div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#68716e]"><Package size={13} className="text-[#0f766e]"/> Alkatrészek</div><div className="mt-1 text-[14px] font-extrabold">{summary.partCount} tétel</div>{summary.owner && <div className="mt-1 text-[10px] text-[#68716e]">Összesen: {money(summary.partsTotal)}</div>}</div></div>{summary.owner && <div className="mt-2 flex justify-between rounded-xl bg-[#e8f3f0] px-3 py-2 text-[11px] font-bold"><span>Munka + alkatrész</span><span className="text-[#0f766e]">{money((summary.laborTotal || 0) + summary.partsTotal)}</span></div>}</aside>;
}
