import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";

export default function AuthCallback() {
  const navigate = useNavigate();
  const { setAuthError } = useSessionContext();
  useEffect(() => {
    let active = true;
    const finish = async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          setAuthError(error.message);
          if (active) navigate("/login", { replace: true });
          return;
        }
      }
      if (active) navigate("/", { replace: true });
    };
    void finish();
    return () => { active = false; };
  }, [navigate, setAuthError]);
  return <main className="min-h-screen grid place-items-center bg-[#f7f7f4] text-sm font-medium text-[#52615b]">Bejelentkezés ellenőrzése…</main>;
}
