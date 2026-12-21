import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { SessionContextProvider, useSessionContext } from "@/components/SessionContextProvider";
import WorkshopResourceLinks from "@/components/WorkshopResourceLinks";
import { supabase } from "@/integrations/supabase/client";
import Index from "./pages/Index";
import DesignPreview from "./pages/DesignPreview";
import Customers from "./pages/Customers";
import WorkOrderAssets from "./pages/WorkOrderAssets";
import CompletedWorkOrders from "./pages/CompletedWorkOrders";
import WorkOrderPdf from "./pages/WorkOrderPdf";
import ServiceRates from "./pages/ServiceRates";
import ManualWorkTime from "./pages/ManualWorkTime";
import Appointments from "./pages/Appointments";
import Inventory from "./pages/Inventory";
import InspectionReminders from "./pages/InspectionReminders";
import Vehicles from "./pages/Vehicles";
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();
const THEME_STORAGE_KEY = "regotech-visual-theme";
function ThemeControl() {
  const [motorsport, setMotorsport] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) !== "light");
  useEffect(() => {
    document.body.classList.toggle("motorsport", motorsport);
    localStorage.setItem(THEME_STORAGE_KEY, motorsport ? "motorsport" : "light");
  }, [motorsport]);
  return <button type="button" onClick={() => setMotorsport((current) => !current)} aria-label={motorsport ? "Eredeti világos felület visszaállítása" : "Motorsport felület bekapcsolása"} title={motorsport ? "Eredeti világos felület" : "Motorsport felület"} className="fixed bottom-4 right-4 z-[60] grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-[#1769d2] text-white shadow-lg transition hover:scale-105"><span className="sr-only">{motorsport ? "Eredeti világos felület visszaállítása" : "Motorsport felület bekapcsolása"}</span>{motorsport ? <Sun size={18}/> : <Moon size={18}/>}</button>;
}
function ProtectedApp({ children }: { children: React.ReactNode }) {
  const { session, loading, recoveryRequired } = useSessionContext();
  if (loading) return <main className="min-h-screen grid place-items-center bg-[#f7f7f4] text-sm text-[#52615b]">Betöltés…</main>;
  if (!session) return <Navigate to="/login" replace />;
  if (recoveryRequired) return <Navigate to="/reset-password" replace />;
  return children;
}
function OwnerOnly({ children }: { children: React.ReactNode }) {
  const { session } = useSessionContext();
  const [loading, setLoading] = useState(true); const [isOwner, setIsOwner] = useState(false);
  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!session?.user.id) { setLoading(false); return; }
      const { data } = await supabase.from("workshop_members").select("role").eq("user_id", session.user.id).maybeSingle();
      if (active) { setIsOwner(data?.role === "owner"); setLoading(false); }
    };
    void check(); return () => { active = false; };
  }, [session?.user.id]);
  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f7f7f4] text-sm text-[#52615b]">Jogosultság ellenőrzése…</main>;
  if (!isOwner) return <main className="grid min-h-screen place-items-center bg-[#f7f7f4] p-6 text-center"><div className="rounded-2xl border border-[#e9e9e3] bg-white p-8"><h1 className="text-lg font-bold">Csak a műhely tulajdonosa láthatja</h1><p className="mt-2 text-sm text-[#68716e]">Ez az oldal pénzügyi adatokat tartalmaz.</p></div></main>;
  return children;
}
function RecoveryPage() {
  const { session, loading, recoveryRequired } = useSessionContext();
  if (loading) return null;
  if (!session) return <Navigate to="/login" replace />;
  if (!recoveryRequired) return <Navigate to="/" replace />;
  return <ResetPassword />;
}
function PublicLogin() {
  const { session, loading, recoveryRequired } = useSessionContext();
  if (loading) return null;
  if (session) return <Navigate to={recoveryRequired ? "/reset-password" : "/"} replace />;
  return <Login />;
}
const App = () => (
  <QueryClientProvider client={queryClient}><TooltipProvider><Toaster/><Sonner/><BrowserRouter><SessionContextProvider><ThemeControl/><WorkshopResourceLinks/><Routes>
    <Route path="/login" element={<PublicLogin/>}/><Route path="/auth/callback" element={<AuthCallback/>}/><Route path="/reset-password" element={<RecoveryPage/>}/>
    <Route path="/" element={<ProtectedApp><Index/></ProtectedApp>}/><Route path="/design-preview" element={<ProtectedApp><DesignPreview/></ProtectedApp>}/><Route path="/customers" element={<ProtectedApp><Customers/></ProtectedApp>}/><Route path="/vehicles" element={<ProtectedApp><Vehicles/></ProtectedApp>}/><Route path="/appointments" element={<ProtectedApp><Appointments/></ProtectedApp>}/><Route path="/inspection-reminders" element={<ProtectedApp><InspectionReminders/></ProtectedApp>}/>
    <Route path="/work-order-assets" element={<ProtectedApp><WorkOrderAssets/></ProtectedApp>}/><Route path="/inventory" element={<ProtectedApp><Inventory/></ProtectedApp>}/><Route path="/completed-work-orders" element={<ProtectedApp><OwnerOnly><CompletedWorkOrders/></OwnerOnly></ProtectedApp>}/><Route path="/work-orders/:id/pdf" element={<ProtectedApp><OwnerOnly><WorkOrderPdf/></OwnerOnly></ProtectedApp>}/><Route path="/service-rates" element={<ProtectedApp><OwnerOnly><ServiceRates/></OwnerOnly></ProtectedApp>}/><Route path="/manual-work-time" element={<ProtectedApp><OwnerOnly><ManualWorkTime/></OwnerOnly></ProtectedApp>}/>
    <Route path="*" element={<NotFound/>}/>
  </Routes></SessionContextProvider></BrowserRouter></TooltipProvider></QueryClientProvider>
);
export default App;
