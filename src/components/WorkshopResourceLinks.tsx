import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckSquare, Eye, KeyRound, PackagePlus, Wrench } from "lucide-react";
import { useSessionContext } from "@/components/SessionContextProvider";
import WorkOrderSummary from "@/components/WorkOrderSummary";

export default function WorkshopResourceLinks() {
  const { session } = useSessionContext();
  const [selectedWorkOrder, setSelectedWorkOrder] = useState("");
  useEffect(() => {
    const selectOrder = (event: Event) => setSelectedWorkOrder((event as CustomEvent<string>).detail);
    window.addEventListener("work-order-selected", selectOrder);
    return () => window.removeEventListener("work-order-selected", selectOrder);
  }, []);
  if (!session) return null;
  return <><nav aria-label="Műhelyeszközök" className="fixed bottom-4 right-4 z-50 flex flex-wrap justify-end gap-2 rounded-2xl border border-[#dfe8e2] bg-white/95 p-2 shadow-lg backdrop-blur sm:bottom-6 sm:right-6"><Link to="/design-preview" className="flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-[#1769d2] hover:bg-[#edf4ff]"><Eye size={15}/>BMW előnézet</Link><Link to="/daily-tasks" className="flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#e8f3f0]"><CheckSquare size={15}/>Napi teendők</Link><Link to="/parts-extension" className="flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#e8f3f0]"><KeyRound size={15}/>Bárdi import</Link><Link to="/work-order-assets" className="flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#e8f3f0]"><Wrench size={15}/>Fotók és alkatrészek</Link><Link to="/inventory" className="flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#e8f3f0]"><PackagePlus size={15}/>Alkatrészkészlet</Link>{selectedWorkOrder && <Link to={`/work-order-assets?workOrder=${encodeURIComponent(selectedWorkOrder)}`} className="flex h-10 items-center gap-2 rounded-xl bg-[#0f766e] px-3 text-[11px] font-bold text-white hover:bg-[#0b625c]"><PackagePlus size={15}/>Alkatrész hozzáadása ehhez a munkalaphoz</Link>}</nav><WorkOrderSummary/></>;
}
