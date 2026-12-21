import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Circle, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Task = { id: string; title: string; is_done: boolean };
const dateKey = () => { const today = new Date(); return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`; };

export default function DailyTasksWidget({ workshopId }: { workshopId: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const today = dateKey();
  const load = useCallback(async () => {
    if (!workshopId) return;
    const { data, error: taskError } = await supabase.from("workshop_daily_tasks").select("id, title, is_done").eq("workshop_id", workshopId).eq("task_date", today).order("created_at");
    if (taskError) setError(getAuthErrorMessage(taskError)); else setTasks((data || []) as Task[]);
  }, [workshopId, today]);
  useEffect(() => { void load(); }, [load]);
  const addTask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!workshopId || !title.trim()) return;
    setSaving(true); setError("");
    const { error: insertError } = await supabase.from("workshop_daily_tasks").insert({ workshop_id: workshopId, title: title.trim(), task_date: today });
    setSaving(false);
    if (insertError) { setError(getAuthErrorMessage(insertError)); return; }
    setTitle(""); await load();
  };
  const toggle = async (task: Task) => {
    const { error: updateError } = await supabase.from("workshop_daily_tasks").update({ is_done: !task.is_done }).eq("id", task.id);
    if (updateError) setError(getAuthErrorMessage(updateError)); else await load();
  };
  const completed = tasks.filter((task) => task.is_done).length;
  return <section className="mt-6 rounded-[20px] border border-[#e9e9e3] bg-white p-5 shadow-[0_2px_8px_rgba(35,47,43,.025)] md:p-6"><div className="flex items-center justify-between gap-3"><div><div className="text-[10px] font-bold uppercase tracking-[1.3px] text-[#0f766e]">Mai terv</div><h2 className="mt-1 text-[16px] font-bold">Napi teendők <span className="ml-1 text-[11px] font-semibold text-[#89928f]">{completed}/{tasks.length} kész</span></h2></div><Link to="/daily-tasks" className="flex h-9 items-center gap-1.5 rounded-xl border border-[#dce8e2] px-3 text-[10px] font-bold text-[#0f766e] hover:bg-[#f2f8f5]">Teljes lista <ArrowUpRight size={13}/></Link></div>
    <form onSubmit={addTask} className="mt-4 flex gap-2"><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Mai teendő hozzáadása…" aria-label="Mai teendő" className="h-10 min-w-0 flex-1 rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3 text-[11px] outline-none focus:border-[#0f766e]"/><button disabled={saving} aria-label="Teendő hozzáadása" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0f766e] text-white disabled:opacity-60"><Plus size={16}/></button></form>
    {error && <p role="alert" className="mt-3 text-[10px] text-[#984e43]">{error}</p>}
    <div className="mt-3 divide-y divide-[#f0f0ec]">{tasks.slice(0, 5).map((task) => <div key={task.id} className="flex items-center gap-2.5 py-2.5"><button type="button" aria-label={task.is_done ? "Visszaállítás elvégzetlenre" : "Elvégzettnek jelölés"} onClick={() => void toggle(task)} className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${task.is_done ? "bg-[#e8f3f0] text-[#0f766e]" : "border border-[#e6e8e2] text-[#a2aaa5]"}`}>{task.is_done ? <Check size={13}/> : <Circle size={12}/>}</button><span className={`min-w-0 flex-1 truncate text-[11px] font-semibold ${task.is_done ? "text-[#89928f] line-through" : "text-[#3b4945]"}`}>{task.title}</span></div>)}{tasks.length === 0 && <p className="py-4 text-center text-[11px] text-[#89928f]">Még nincs felvéve mai teendő.</p>}{tasks.length > 5 && <Link to="/daily-tasks" className="block pt-2 text-center text-[10px] font-bold text-[#0f766e]">+ {tasks.length - 5} további teendő</Link>}</div>
  </section>;
}
