import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Camera, CarFront, ClipboardList, PackagePlus } from "lucide-react";
import VhcChecklist from "@/components/VhcChecklist";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

type WorkOrder = { id: string; number: string; customer: string; asset: string; category: string; issue: string; status: string; date: string; technician: string; plate: string | null; make_model: string | null; vin: string | null; year: string | null; workshop_id: string };

export default function WorkOrderDetails() {
  const { id = "" } = useParams();
  const { session } = useSessionContext();
  const [order, setOrder] = useState<WorkOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.user.id || !id) return;
      const { data: membership, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
      if (memberError || !membership) { if (active) { setError(memberError ? getAuthErrorMessage(memberError) : "Nem található műhelytagság."); setLoading(false); } return; }
      const { data, error: orderError } = await supabase.from("work_orders_team").select("id, number, customer, asset, category, issue, status, date, technician, plate, make_model, vin, year, workshop_id").eq("id", id).eq("workshop_id", membership.workshop_id).maybeSingle();
      if (!active) return;
      if (orderError || !data) setError(orderError ? getAuthErrorMessage(orderError) : "A munkalap nem található."); else setOrder(data as WorkOrder);
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [session?.user.id, id]);
  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f7f7f4] text-sm text-[#52615b]">Munkalap betöltése…</main>;
  if (!order) return <main className="grid min-h-screen place-items-center bg-[#f7f7f4] p-5 text-center text-sm text-[#984e43]">{error || "A munkalap nem található."}</main>;
  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-7 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[1100px]"><Link to="/" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Munkalapok</Link><header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.4px] text-[#0f766e]"><ClipboardList size={15}/>Munkalap részletei</div><h1 className="text-[30px] font-bold tracking-[-1px]">{order.number}</h1><p className="mt-1 text-[12px] text-[#7c8581]">{order.customer} · {order.asset}</p></div><Link to={`/work-order-assets?workOrder=${encodeURIComponent(order.id)}`} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 text-[11px] font-bold text-white"><Camera size={15}/>Fotók és alkatrészek</Link></header><section className="mt-6 grid gap-3 rounded-[20px] border border-[#e9e9e3] bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"><Info label="Jármű / eszköz" value={order.asset}/><Info label="Rendszám" value={order.plate || "—"}/><Info label="Márka / típus" value={order.make_model || "—"}/><Info label="Státusz" value={order.status}/><Info label="Szerviztípus" value={order.category}/><Info label="Felelős technikus" value={order.technician}/><Info label="Rögzítve" value={order.date}/><Info label="Alvázszám" value={order.vin || "—"}/><div className="sm:col-span-2 lg:col-span-4"><div className="text-[9px] font-bold uppercase tracking-wide text-[#89928f]">Hiba / elvégzendő munka</div><p className="mt-1 text-[12px] font-semibold">{order.issue}</p></div></section><VhcChecklist workOrderId={order.id} workshopId={order.workshop_id} workOrderNumber={order.number}/></div></main>;
}
function Info({ label, value }: { label: string; value: string }) { return <div className="min-w-0"><div className="text-[9px] font-bold uppercase tracking-wide text-[#89928f]">{label}</div><div className="mt-1 truncate text-[12px] font-semibold">{value}</div></div>; }
