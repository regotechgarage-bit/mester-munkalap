import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarDays, Check, CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Task = { id: string; title: string; note: string | null; task_date: string; is_done: boolean };
const todayKey = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };

export default function DailyTasks() {
  const { session } = useSessionContext();
  const [workshopId, setWorkshopId] = useState("");
  const [date, setDate] = useState(todayKey());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadTasks = useCallback(async (id: string, selectedDate: string) => {
    const { data, error: taskError } = await supabase.from("workshop_daily_tasks").select("id, title, note, task_date, is_done").eq("workshop_id", id).eq("task_date", selectedDate).order("created_at");
    if (taskError) setError(getAuthErrorMessage(taskError)); else setTasks((data || []) as Task[]);
  }, []);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!session?.user.id) return;
      setLoading(true);
      const { data, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
      if (!active) return;
      if (memberError) { setError(getAuthErrorMessage(memberError)); setLoading(false); return; }
      if (!data) { setError("Nem található műhelytagság."); setLoading(false); return; }
      setWorkshopId(data.workshop_id);
      await loadTasks(data.workshop_id, date);
      if (active) setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [session?.user.id, date, loadTasks]);

  const addTask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!workshopId || !title.trim()) return;
    setSaving(true); setError("");
    const { error: insertError } = await supabase.from("workshop_daily_tasks").insert({ workshop_id: workshopId, title: title.trim(), note: note.trim() || null, task_date: date, created_by: session?.user.id });
    setSaving(false);
    if (insertError) { setError(getAuthErrorMessage(insertError)); return; }
    setTitle(""); setNote(""); await loadTasks(workshopId, date);
  };
  const toggleTask = async (task: Task) => {
    const { error: updateError } = await supabase.from("workshop_daily_tasks").update({ is_done: !task.is_done }).eq("id", task.id);
    if (updateError) setError(getAuthErrorMessage(updateError)); else await loadTasks(workshopId, date);
  };
  const deleteTask = async (id: string) => {
    const { error: deleteError } = await supabase.from("workshop_daily_tasks").delete().eq("id", id);
    if (deleteError) setError(getAuthErrorMessage(deleteError)); else await loadTasks(workshopId, date);
  };
  const completed = useMemo(() => tasks.filter((task) => task.is_done).length, [tasks]);
  const dayLabel = new Date(`${date}T12:00:00`).toLocaleDateString("hu-HU", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-7 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[850px]"><Link to="/" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Munkalapok</Link><header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.4px] text-[#0f766e]"><CalendarDays size={15}/>Műhelytervező</div><h1 className="text-[30px] font-bold tracking-[-1px]">Napi teendők</h1><p className="mt-1 text-[13px] capitalize text-[#7c8581]">{dayLabel}</p></div><label className="text-[10px] font-bold text-[#68716e]">Nap kiválasztása<input aria-label="Nap kiválasztása" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 block h-11 rounded-xl border border-[#e6e8e2] bg-white px-3 text-[12px]"/></label></header>
    {error && <div role="alert" className="mt-5 rounded-xl border border-[#efcdc6] bg-[#fff4f1] px-4 py-3 text-[12px] text-[#984e43]">{error}</div>}
    <section className="mt-7 rounded-[22px] border border-[#e9e9e3] bg-white p-5 shadow-[0_3px_15px_rgba(35,47,43,.035)] sm:p-7"><div className="flex items-center justify-between gap-4"><div><h2 className="text-[15px] font-bold">Mai feladatok</h2><p className="mt-1 text-[11px] text-[#89928f]">{completed} / {tasks.length} elvégezve</p></div><div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#e8f3f0] text-[#0f766e]"><CheckCircle2 size={21}/></div></div>
      <form onSubmit={addTask} className="mt-5 grid gap-2 sm:grid-cols-[1fr_1.2fr_auto]"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Teendő megnevezése" className="h-11 rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 text-[12px] outline-none focus:border-[#0f766e]"/><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Rövid megjegyzés (opcionális)" className="h-11 rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 text-[12px] outline-none focus:border-[#0f766e]"/><button disabled={saving} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 text-[11px] font-bold text-white disabled:opacity-60"><Plus size={15}/>{saving ? "Mentés…" : "Hozzáadás"}</button></form>
      <div className="mt-5 divide-y divide-[#f0f0ec]">{loading ? <p className="py-10 text-center text-[12px] text-[#89928f]">Teendők betöltése…</p> : tasks.map((task) => <article key={task.id} className="flex items-center gap-3 py-4"><button type="button" onClick={() => void toggleTask(task)} aria-label={task.is_done ? "Visszaállítás elvégzetlenre" : "Teendő elvégzettnek jelölése"} className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${task.is_done ? "bg-[#e8f3f0] text-[#0f766e]" : "border border-[#e6e8e2] text-[#a2aaa5] hover:border-[#0f766e]"}`}>{task.is_done ? <Check size={16}/> : <Circle size={15}/>}</button><div className="min-w-0 flex-1"><div className={`text-[12px] font-bold ${task.is_done ? "text-[#89928f] line-through" : "text-[#263431]"}`}>{task.title}</div>{task.note && <p className="mt-1 text-[10px] text-[#89928f]">{task.note}</p>}</div><button type="button" onClick={() => void deleteTask(task.id)} aria-label={`${task.title} törlése`} className="rounded-lg p-2 text-[#89928f] hover:bg-[#fff4f1] hover:text-[#984e43]"><Trash2 size={15}/></button></article>)}{!loading && tasks.length === 0 && <div className="py-12 text-center"><div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-[#f4f6f2] text-[#89928f]"><Circle size={20}/></div><p className="text-[12px] font-bold">Erre a napra még nincs teendő.</p><p className="mt-1 text-[10px] text-[#89928f]">Írd be fent, mi a mai feladat.</p></div>}</div>
    </section></div></main>;
}
