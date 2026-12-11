import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import "./auth.css";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const { setRecoveryRequired } = useSessionContext();
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) { setError(updateError.message); return; }
    setRecoveryRequired(false); navigate("/", { replace: true });
  };
  return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><div className="auth-logo">RG</div><div><strong>RegoTech <span>Garage</span></strong><small>Szervizkezelő</small></div></div><div className="auth-intro"><span className="auth-kicker">Fiókbiztonság</span><h1>Új jelszó</h1><p>Válassz új jelszót a fiókodhoz.</p></div><form className="auth-reset-form" onSubmit={submit}><label>Új jelszó<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Legalább 8 karakter"/></label>{error && <p role="alert" className="auth-error">{error}</p>}<button disabled={saving}>{saving ? "Mentés…" : "Jelszó mentése"}</button></form></section></main>;
}
