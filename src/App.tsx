import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { SessionContextProvider, useSessionContext } from "@/components/SessionContextProvider";
import Index from "./pages/Index";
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

function ProtectedApp({ children }: { children: React.ReactNode }) {
  const { session, loading, recoveryRequired } = useSessionContext();
  if (loading) return <main className="min-h-screen grid place-items-center bg-[#f7f7f4] text-sm text-[#52615b]">Betöltés…</main>;
  if (!session) return <Navigate to="/login" replace />;
  if (recoveryRequired) return <Navigate to="/reset-password" replace />;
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
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <SessionContextProvider>
          <Routes>
            <Route path="/login" element={<PublicLogin />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/reset-password" element={<RecoveryPage />} />
            <Route path="/" element={<ProtectedApp><Index /></ProtectedApp>} />
            <Route path="/customers" element={<ProtectedApp><Customers /></ProtectedApp>} />
            <Route path="/work-order-assets" element={<ProtectedApp><WorkOrderAssets /></ProtectedApp>} />
            <Route path="/completed-work-orders" element={<ProtectedApp><CompletedWorkOrders /></ProtectedApp>} />
            <Route path="/work-orders/:id/pdf" element={<ProtectedApp><WorkOrderPdf /></ProtectedApp>} />
            <Route path="/service-rates" element={<ProtectedApp><ServiceRates /></ProtectedApp>} />
            <Route path="/manual-work-time" element={<ProtectedApp><ManualWorkTime /></ProtectedApp>} />
            <Route path="/appointments" element={<ProtectedApp><Appointments /></ProtectedApp>} />
            <Route path="/inventory" element={<ProtectedApp><Inventory /></ProtectedApp>} />
            <Route path="/inspection-reminders" element={<ProtectedApp><InspectionReminders /></ProtectedApp>} />
            <Route path="/vehicles" element={<ProtectedApp><Vehicles /></ProtectedApp>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </SessionContextProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
