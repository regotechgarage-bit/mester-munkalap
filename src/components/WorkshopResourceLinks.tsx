import { Link } from "react-router-dom";
import { PackagePlus, Wrench } from "lucide-react";
import { useSessionContext } from "@/components/SessionContextProvider";

export default function WorkshopResourceLinks() {
  const { session } = useSessionContext();
  if (!session) return null;
  return <nav aria-label="Műhelyeszközök" className="fixed bottom-4 right-4 z-50 flex gap-2 rounded-2xl border border-[#dfe8e2] bg-white/95 p-2 shadow-lg backdrop-blur sm:bottom-6 sm:right-6"><Link to="/work-order-assets" className="flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#e8f3f0]"><Wrench size={15}/>Fotók és alkatrészek</Link><Link to="/inventory" className="flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#e8f3f0]"><PackagePlus size={15}/>Alkatrészkészlet</Link></nav>;
}
