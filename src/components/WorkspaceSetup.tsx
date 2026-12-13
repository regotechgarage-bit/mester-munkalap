import { useState } from "react";
import { ClipboardList, UsersRound } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error";

export function WorkspaceSetup({ user, onComplete }: { user: User; onComplete: () => void }) {
  const [mode, setMode] = useState<"create" | "join">("create");
  const [fullName, setFullName] = useState((user.user_metadata?.full_name as string) || "");
  const [jobTitle, setJobTitle] = useState("Technikus");
  const [workshopName, setWorkshopName] = useState("RegoTech Garage");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const { error: profileError } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: fullName.trim(),
      job_title: jobTitle.trim(),
      updated_at: new Date().toISOString(),
    });
    if (profileError) {
      setSaving(false);
      setError(getAuthErrorMessage(profileError));
      return;
    }

    const { data, error: workspaceError } = mode === "create"
      ? await supabase.rpc("create_workshop", { p_name: workshopName.trim() })
      : await supabase.rpc("join_workshop", { p_code: inviteCode.trim().toUpperCase() });
    setSaving(false);
    if (workspaceError) {
      setError(getAuthErrorMessage(workspaceError));
      return;
    }
    if (!data) {
      setError("A műhely létrehozása nem sikerült.");
      return;
    }
    onComplete();
  };

  const fieldClass = "mt-1.5 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 py-3 text-[12px] outline-none focus:border-[#0f766e]";

  return (
    <main className="min-h-screen bg-[#f7f7f4] px-4 py-10 text-[#202b2a] md:grid md:place-items-center">
      <section className="mx-auto w-full max-w-[560px] rounded-[24px] border border-[#e7e9e3] bg-white p-6 shadow-[0_12px_36px_rgba(35,47,43,.07)] md:p-9">
        <div className="mb-7 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-[#0f766e] text-white"><ClipboardList size={22} /></div>
          <div><div className="text-[15px] font-extrabold">RegoTech <span className="text-[#0f766e]">Garage</span></div><div className="mt-1 text-[10px] font-semibold uppercase tracking-[1.2px] text-[#89928f]">Első beállítás</div></div>
        </div>
        <h1 className="text-[25px] font-bold tracking-[-.8px]">Állítsuk be a műhelyedet</h1>
        <p className="mt-2 text-[12px] leading-relaxed text-[#7b8580]">A munkalapok csak a műhelyed meghívott tagjai számára lesznek elérhetők.</p>
        <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-[#f5f6f2] p-1">
          <button type="button" onClick={() => setMode("create")} className={`rounded-lg py-2.5 text-[11px] font-bold ${mode === "create" ? "bg-white text-[#0f766e] shadow-sm" : "text-[#75807a]"}`}>Új műhely létrehozása</button>
          <button type="button" onClick={() => setMode("join")} className={`rounded-lg py-2.5 text-[11px] font-bold ${mode === "join" ? "bg-white text-[#0f766e] shadow-sm" : "text-[#75807a]"}`}>Csatlakozás kóddal</button>
        </div>
        <form onSubmit={submit} className="mt-5 grid gap-4">
          <label className="text-[11px] font-semibold text-[#58625e]">Teljes név<input required value={fullName} onChange={(event) => setFullName(event.target.value)} className={fieldClass} placeholder="Pl. Kovács János" /></label>
          <label className="text-[11px] font-semibold text-[#58625e]">Beosztás<input required value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} className={fieldClass} placeholder="Pl. Autószerelő" /></label>
          {mode === "create" ? (
            <label className="text-[11px] font-semibold text-[#58625e]">Műhely neve<input required minLength={2} maxLength={80} value={workshopName} onChange={(event) => setWorkshopName(event.target.value)} className={fieldClass} /></label>
          ) : (
            <label className="text-[11px] font-semibold text-[#58625e]">Műhely meghívókód<input required minLength={16} maxLength={16} autoCapitalize="characters" value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} className={`${fieldClass} uppercase tracking-[2px]`} placeholder="16 karakteres kód" /></label>
          )}
          {error && <p role="alert" className="rounded-xl bg-[#fff3f0] px-3 py-2.5 text-[11px] text-[#984e43]">{error}</p>}
          <button disabled={saving} className="mt-1 flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f766e] text-[12px] font-bold text-white hover:bg-[#0b625c] disabled:opacity-60">{mode === "create" ? <ClipboardList size={15} /> : <UsersRound size={15} />}{saving ? "Mentés…" : mode === "create" ? "Műhely létrehozása" : "Csatlakozás a műhelyhez"}</button>
        </form>
      </section>
    </main>
  );
}
