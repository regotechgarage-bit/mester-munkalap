import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error";

type SessionContextValue = {
  session: Session | null;
  loading: boolean;
  recoveryRequired: boolean;
  setRecoveryRequired: (value: boolean) => void;
  authError: string;
  setAuthError: (value: string) => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionContextProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recoveryRequired, setRecoveryRequired] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setAuthError(getAuthErrorMessage(error));
      setSession(data.session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") setRecoveryRequired(true);
      if (event === "SIGNED_OUT") {
        setRecoveryRequired(false);
        setAuthError("");
      }
      if (event === "SIGNED_IN") setAuthError("");
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  const value = useMemo(() => ({ session, loading, recoveryRequired, setRecoveryRequired, authError, setAuthError }), [session, loading, recoveryRequired, authError]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessionContext() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSessionContext must be used within SessionContextProvider");
  return value;
}
