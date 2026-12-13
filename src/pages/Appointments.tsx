import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, Wrench, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Vehicle = { id: string; plate: string | null; make_model: string | null; vin: string | null; year: string | null };
type Customer = { id: string; name: string; company_name: string | null; vehicles: Vehicle[] };
type Appointment = { id: string; workshop_id: string; customer_id: string; vehicle_id: string | null; scheduled_at: string; duration_minutes: number; note: string | null; status: "scheduled" | "converted" | "cancelled"; work_order_id: string | null };
const input = "mt-1.5 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 py-3 text-[12px] outline-none focus:border-[#0f766e]";
const localInputValue = (date: Date) => { const offset = date.getTimezoneOffset() * 60000; return new Date(date.getTime() - offset).toISOString().slice(0, 16); };
const startOfDay = (date: Date) => { const day = new Date(date); day.setHours(0, 0, 0, 0); return day; };
const weekStart = (date: Date) => { const day = startOfDay(date); day.setDate(day.getDate() - ((day.getDay() + 6) % 7)); return day; };
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dateLabel = (date: Date, options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) => new Intl.DateTimeFormat("hu-HU", options).format(date);

export default function Appointments() {
  const { session } = useSessionContext();
  const [workshopId, setWorkshopId] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [profileName, setProfileName] = useState("");
  const [anchorDate, setAnchorDate] = useState(startOfDay(new Date()));
  const [view, setView] = useState<"week" | "day">("week");
  const [modal, setModal] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const [{ data: member, error: memberError }, { data: profile }] = await Promise.all([
      supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle(),
      supabase.from("profiles").select("full_name").eq("id", session.user.id).maybeSingle(),
    ]);
    if (memberError) { setError(getAuthErrorMessage(memberError)); return; }
    if (!member) return;
    setWorkshopId(member.workshop_id); setProfileName(profile?.full_name || "");
    const [{ data: customerRows, error: customersError }, { data: rows, error: appointmentsError }] = await Promise.all([
      supabase.from("customers").select("id, name, company_name, vehicles(id, plate, make_model, vin, year)").eq("workshop_id", member.workshop_id).order("name"),
      supabase.from("appointments").select("*").eq("workshop_id", member.workshop_id).order("scheduled_at"),
    ]);
    if (customersError || appointmentsError) { setError(getAuthErrorMessage(customersError || appointmentsError)); return; }
    setCustomers((customerRows || []) as Customer[]); setAppointments((rows || []) as Appointment[]);
  }, [session?.user.id]);
  useEffect(() => { void load(); }, [load]);

  const visibleDays = useMemo(() => {
    if (view === "day") return [startOfDay(anchorDate)];
    const first = weekStart(anchorDate);
    return Array.from({ length: 7 }, (_, index) => { const day = new Date(first); day.setDate(first.getDate() + index); return day; });
  }, [anchorDate, view]);
  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const moveRange = (amount: number) => { const next = new Date(anchorDate); next.setDate(next.getDate() + amount * (view === "week" ? 7 : 1)); setAnchorDate(next); };
  const openNew = (date: Date) => { const planned = new Date(date); planned.setHours(9, 0, 0, 0); setScheduledAt(localInputValue(planned)); setCustomerId(""); setVehicleId(""); setNote(""); setError(""); setModal(true); };

  const saveAppointment = async (event: React.FormEvent) => {
    event.preventDefault(); if (!workshopId || !customerId || !scheduledAt) return;
    setSaving(true); setError("");
    const { error: saveError } = await supabase.from("appointments").insert({ workshop_id: workshopId, customer_id: customerId, vehicle_id: vehicleId || null, scheduled_at: new Date(scheduledAt).toISOString(), note: note.trim() || null });
    setSaving(false);
    if (saveError) { setError(getAuthErrorMessage(saveError)); return; }
    setModal(false); await load();
  };

  const convertToWorkOrder = async (appointment: Appointment) => {
    const customer = customers.find((item) => item.id === appointment.customer_id);
    if (!customer || !workshopId) return;
    setBusyId(appointment.id); setError("");
    const { data: existing, error: existingError } = await supabase.from("work_orders").select("number").eq("workshop_id", workshopId);
    if (existingError) { setError(getAuthErrorMessage(existingError)); setBusyId(""); return; }
    const nextNumber = Math.max(2042, ...(existing || []).map((row) => Number(String(row.number).replace(/^ML-/, "")) || 0)) + 1;
    const vehicle = customer.vehicles.find((item) => item.id === appointment.vehicle_id);
    const asset = vehicle ? [vehicle.make_model, vehicle.plate].filter(Boolean).join(" · ") || "Jármű" : "Jármű / berendezés";
    const { data: order, error: insertError } = await supabase.from("work_orders").insert({
      workshop_id: workshopId,
      number: `ML-${nextNumber}`,
      customer: customer.company_name || customer.name,
      asset,
      category: "Autószerviz",
      issue: appointment.note || "Tervezett szervizmunka",
      status: "Várakozik",
      date: new Date(appointment.scheduled_at).toLocaleString("hu-HU", { dateStyle: "short", timeStyle: "short" }),
      technician: profileName || "Technikus",
      plate: vehicle?.plate,
      make_model: vehicle?.make_model,
      vin: vehicle?.vin,
      year: vehicle?.year,
    }).select("id").single();
    if (insertError) { setError(getAuthErrorMessage(insertError)); setBusyId(""); return; }
    const { error: updateError } = await supabase.from("appointments").update({ status: "converted", work_order_id: order.id }).eq("id", appointment.id);
    setBusyId("");
    if (updateError) { setError(getAuthErrorMessage(updateError)); return; }
    await load();
  };
  const cancelAppointment = async (appointment: Appointment) => {
    const { error: cancelError } = await supabase.from("appointments").update({ status: "cancelled" }).eq("id", appointment.id);
    if (cancelError) setError(getAuthErrorMessage(cancelError)); else await load();
  };
  const lookupCustomer = (id: string) => customers.find((customer) => customer.id === id);
  const getDayAppointments = (day: Date) => appointments.filter((appointment) => dateKey(new Date(appointment.scheduled_at)) === dateKey(day)).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const rangeLabel = view === "day" ? dateLabel(anchorDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : `${dateLabel(visibleDays[0], { day: "numeric", month: "long" })} – ${dateLabel(visibleDays[6], { day: "numeric", month: "long", year: "numeric" })}`;

  return <main className="min-h-screen bg-[#f7f7f4] px-4 py-6 text-[#202b2a] md:px-8 md:py-9"><div className="mx-auto max-w-[1200px]"><Link to="/" className="mb-5 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Munkalapok</Link><header className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.4px] text-[#0f766e]"><CalendarDays size={15}/>Műhely naptár</div><h1 className="text-[29px] font-bold tracking-[-.8px]">Időpontok</h1><p className="mt-1 text-[12px] text-[#7c8581]">Rögzítsd az ügyfelek érkezését, és alakítsd később munkalappá.</p></div><button onClick={() => openNew(anchorDate)} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 text-[12px] font-bold text-white hover:bg-[#0b625c]"><Plus size={16}/> Új időpont</button></header>{error && <div role="alert" className="mt-5 rounded-xl border border-[#efcdc6] bg-[#fff4f1] px-4 py-3 text-[12px] text-[#984e43]">{error}</div>}<section className="mt-6 overflow-hidden rounded-[20px] border border-[#e9e9e3] bg-white"><div className="flex flex-col justify-between gap-4 border-b border-[#efefeb] p-4 sm:flex-row sm:items-center"><div className="flex items-center gap-3"><div className="flex gap-1 rounded-xl bg-[#f3f5f1] p-1"><button onClick={() => setView("day")} className={`rounded-lg px-3 py-2 text-[11px] font-bold ${view === "day" ? "bg-white text-[#0f766e] shadow-sm" : "text-[#68716e]"}`}>Nap</button><button onClick={() => setView("week")} className={`rounded-lg px-3 py-2 text-[11px] font-bold ${view === "week" ? "bg-white text-[#0f766e] shadow-sm" : "text-[#68716e]"}`}>Hét</button></div><button onClick={() => setAnchorDate(startOfDay(new Date()))} className="rounded-lg border border-[#e8e9e4] px-3 py-2 text-[10px] font-semibold text-[#68716e]">Ma</button></div><div className="flex items-center justify-between gap-3"><button aria-label="Előző" onClick={() => moveRange(-1)} className="rounded-lg border border-[#e8e9e4] p-2 text-[#68716e]"><ChevronLeft size={17}/></button><h2 className="min-w-[210px] text-center text-[12px] font-bold capitalize">{rangeLabel}</h2><button aria-label="Következő" onClick={() => moveRange(1)} className="rounded-lg border border-[#e8e9e4] p-2 text-[#68716e]"><ChevronRight size={17}/></button></div></div><div className={`grid ${view === "day" ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-7"}`}>{visibleDays.map((day) => { const dayAppointments = getDayAppointments(day); return <section key={dateKey(day)} className="min-h-[170px] border-b border-[#efefeb] p-3 md:border-r"><div className="mb-3 flex items-center justify-between"><div><h3 className="text-[11px] font-bold capitalize">{dateLabel(day)}</h3><span className="text-[9px] text-[#929a96]">{dayAppointments.length} időpont</span></div><button aria-label={`${dateLabel(day)} időponthoz`} onClick={() => openNew(day)} className="rounded-lg p-1.5 text-[#0f766e] hover:bg-[#e8f3f0]"><Plus size={15}/></button></div><div className="grid gap-2">{dayAppointments.map((appointment) => { const customer = lookupCustomer(appointment.customer_id); const vehicle = customer?.vehicles.find((item) => item.id === appointment.vehicle_id); return <article key={appointment.id} className={`rounded-xl border p-3 ${appointment.status === "scheduled" ? "border-[#cfe3da] bg-[#f1f8f5]" : appointment.status === "converted" ? "border-[#dfe5ec] bg-[#f5f7fa]" : "border-[#eee5dd] bg-[#faf7f4] opacity-70"}`}><div className="flex items-start justify-between gap-2"><div className="flex items-center gap-1.5 text-[10px] font-bold text-[#0f766e]"><Clock3 size={12}/>{new Date(appointment.scheduled_at).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" })}<span className="font-normal text-[#89928f]">· {appointment.duration_minutes} perc</span></div><span className="text-[9px] font-bold text-[#68716e]">{appointment.status === "scheduled" ? "Foglalva" : appointment.status === "converted" ? "Munkalap" : "Lemondva"}</span></div><div className="mt-2 text-[11px] font-bold">{customer?.company_name || customer?.name || "Ügyfél"}</div>{vehicle && <div className="mt-0.5 text-[10px] text-[#68716e]">{[vehicle.plate, vehicle.make_model].filter(Boolean).join(" · ")}</div>}{appointment.note && <p className="mt-1 line-clamp-2 text-[10px] text-[#7b8580]">{appointment.note}</p>}{appointment.status === "scheduled" && <div className="mt-3 flex flex-wrap gap-1.5"><button disabled={busyId === appointment.id} onClick={() => void convertToWorkOrder(appointment)} className="flex items-center gap-1 rounded-lg bg-[#0f766e] px-2.5 py-1.5 text-[9px] font-bold text-white disabled:opacity-60"><Wrench size={11}/>{busyId === appointment.id ? "Létrehozás…" : "Munkalappá alakítás"}</button><button onClick={() => void cancelAppointment(appointment)} className="rounded-lg border border-[#e8e9e4] bg-white px-2.5 py-1.5 text-[9px] font-semibold text-[#68716e]">Lemondás</button></div>}{appointment.status === "converted" && appointment.work_order_id && <Link to="/" className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-[#0f766e]"><ArrowLeftRight size={12}/>Munkalap megnyitása</Link>}</article>; })}{dayAppointments.length === 0 && <button onClick={() => openNew(day)} className="rounded-xl border border-dashed border-[#e5e9e2] py-5 text-[10px] text-[#a0a8a2] hover:bg-[#fbfcfa]">+ Időpont hozzáadása</button>}</div></section>; })}</div></section></div>{modal && <div className="fixed inset-0 z-40 grid place-items-end bg-[#162522]/40 p-0 backdrop-blur-[2px] sm:place-items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(false); }}><form onSubmit={saveAppointment} className="max-h-[95vh] w-full max-w-[500px] overflow-y-auto rounded-t-[24px] bg-white p-6 shadow-2xl sm:rounded-[24px] sm:p-8"><div className="mb-6 flex items-start justify-between"><div><div className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Naptárbejegyzés</div><h2 className="mt-1 text-[21px] font-bold">Új időpont</h2></div><button type="button" onClick={() => setModal(false)} className="rounded-xl p-2 text-[#89928f] hover:bg-[#f4f5f1]"><X size={18}/></button></div><div className="grid gap-4"><label className="text-[11px] font-semibold text-[#58625e]">Ügyfél *<select required value={customerId} onChange={(event) => { setCustomerId(event.target.value); setVehicleId(""); }} className={input}><option value="">Válassz ügyfelet</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.company_name ? `${customer.company_name} — ${customer.name}` : customer.name}</option>)}</select></label><label className="text-[11px] font-semibold text-[#58625e]">Jármű<select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} disabled={!selectedCustomer?.vehicles.length} className={`${input} disabled:opacity-60`}><option value="">Jármű kiválasztása (nem kötelező)</option>{selectedCustomer?.vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{[vehicle.plate, vehicle.make_model].filter(Boolean).join(" · ") || "Jármű"}</option>)}</select></label><label className="text-[11px] font-semibold text-[#58625e]">Dátum és kezdés *<input required type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} className={input}/></label><label className="text-[11px] font-semibold text-[#58625e]">Megjegyzés / elvégzendő munka<input value={note} onChange={(event) => setNote(event.target.value)} className={input} placeholder="Opcionális"/></label><div className="rounded-xl bg-[#f5f7f3] px-3 py-2 text-[10px] text-[#68716e]">Az időpont alapértelmezett hossza 60 perc.</div></div>{error && <p role="alert" className="mt-4 text-[11px] text-[#984e43]">{error}</p>}<div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setModal(false)} className="h-11 rounded-xl border px-5 text-[12px] font-semibold">Mégse</button><button disabled={saving} className="h-11 rounded-xl bg-[#0f766e] px-5 text-[12px] font-bold text-white disabled:opacity-60">{saving ? "Mentés…" : "Időpont mentése"}</button></div></form></div>}</main>;
}
