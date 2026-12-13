import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Order = { id: string; number: string; customer: string; asset: string; category: string; date: string; plate: string | null; labor_cost: number | null };
export default function CompletedWorkOrders() {
  const { session } = useSessionContext();
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.user.id) return;
      const { data: membership, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
      if (memberError) { if (active) setError(getAuthErrorMessage(memberError)); return; }
      if (!membership) return;
      const { data, error: orderError } = await supabase.from("work_orders").select("id, number, customer, asset, category, date, plate, labor_cost").eq("workshop_id", membership.workshop_id).eq("status", "Elkészült").order("created_at", { ascending: false });
      if (!active) return;
      if (orderError) setError(getAuthErrorMessage(orderError)); else setOrders(data || []);
    };
    void load(); return () => { active = false; };
  }, [session?.user.id]);
  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-8 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[1050px]"><Link to="/" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Munkalapok</Link><div className="mb-7 flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e6f3ef] text-[#0f766e]"><ClipboardCheck size={21}/></div><div><h1 className="text-[28px] font-bold tracking-[-.8px]">Lezárt munkalapok</h1><p className="mt-1 text-[12px] text-[#7c8581]">Megtekintés és nyomtatás PDF-ként.</p></div></div>{error && <div role="alert" className="mb-4 rounded-xl bg-[#fff4f1] p-3 text-[12px] text-[#984e43]">{error}</div>}<div className="overflow-hidden rounded-[20px] border border-[#e9e9e3] bg-white">{orders.map((order) => <div key={order.id} className="flex flex-col justify-between gap-4 border-b border-[#efefeb] p-5 last:border-0 sm:flex-row sm:items-center"><div><div className="text-[10px] font-bold uppercase tracking-[1px] text-[#0f766e]">{order.number} · {order.date}</div><h2 className="mt-1 text-[14px] font-bold">{order.customer}</h2><p className="mt-1 text-[11px] text-[#7b8580]">{order.asset}{order.plate ? ` · ${order.plate}` : ""} · {order.category}</p></div><Link to={`/work-orders/${order.id}/pdf`} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 text-[11px] font-bold text-white hover:bg-[#0b625c]"><FileText size={15}/> PDF megtekintése / letöltése</Link></div>)}{orders.length === 0 && !error && <div className="px-5 py-14 text-center"><FileText className="mx-auto mb-3 text-[#a2aaa5]"/><p className="text-[13px] font-bold">Még nincs lezárt munkalap</p><p className="mt-1 text-[11px] text-[#89928f]">A lezárt munkák itt jelennek meg.</p></div>}</div></div></main>;
}
