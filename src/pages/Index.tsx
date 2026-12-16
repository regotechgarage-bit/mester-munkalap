import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { recognize } from "tesseract.js";
import { Activity, ArrowDownUp, Bell, CalendarClock, CarFront, Check, ChevronDown, ClipboardList, Clock3, Copy, HardHat, Layers3, LogOut, Menu, PackagePlus, Pause, Pencil, Play, Plus, Search, Settings2, SlidersHorizontal, Sparkles, UsersRound, Wrench, X, CircleStop, Trash2 } from "lucide-react";
import { useSessionContext } from "@/components/SessionContextProvider";
import { WorkspaceSetup } from "@/components/WorkspaceSetup";
import { supabase } from "@/integrations/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-error";

type WorkOrder = { id: string; number: string; workshopId: string; customer: string; asset: string; category: string; issue: string; status: "Folyamatban" | "Várakozik" | "Elkészült"; date: string; technician: string; plate: string; makeModel: string; vin: string; year: string; registrationPhoto: string; elapsedSeconds: number; manualMinutes: number; travelKilometers: number; travelMinutes: number; startedAt: number | null; isPaused: boolean; hourlyRate: number | null; laborCost: number | null };
type Profile = { full_name: string; job_title: string };
type SavedCustomer = { id: string; name: string; company_name: string | null; vehicles: { id: string; plate: string | null; make_model: string | null; vin: string | null; year: string | null }[] };
const categories = ["Autószerviz", "Munkagépszerviz", "Műanyag javítás"];
const defaultRates: Record<string, number> = { "Autószerviz": 14000, "Munkagépszerviz": 22000, "Műanyag javítás": 10000 };
const statusStyles: Record<WorkOrder["status"], string> = { Folyamatban: "bg-[#e2f2ef] text-[#13766d]", Várakozik: "bg-[#fff1dc] text-[#a66512]", Elkészült: "bg-[#e9edf3] text-[#58677c]" };
const formatDuration = (seconds: number) => `${Math.floor(seconds / 3600).toString().padStart(2, "0")}:${Math.floor((seconds % 3600) / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
let canShowMoney = false;
const currency = (value: number) => canShowMoney ? `${Math.round(value).toLocaleString("hu-HU")} Ft` : "••••";
const fromRow = (row: any): WorkOrder => ({ id: row.id, number: row.number, workshopId: row.workshop_id, customer: row.customer, asset: row.asset, category: row.category, issue: row.issue, status: row.status, date: row.date, technician: row.technician, plate: row.plate || "", makeModel: row.make_model || "", vin: row.vin || "", year: row.year || "", registrationPhoto: row.registration_photo || "", elapsedSeconds: row.elapsed_seconds || 0, manualMinutes: row.manual_minutes || 0, travelKilometers: Number(row.travel_kilometers || 0), travelMinutes: Number(row.travel_minutes || 0), startedAt: row.started_at ? new Date(row.started_at).getTime() : null, isPaused: row.is_paused || false, hourlyRate: row.hourly_rate ? Number(row.hourly_rate) : null, laborCost: row.labor_cost === null ? null : Number(row.labor_cost) });

export default function Index() {
  const { session } = useSessionContext();
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [profile, setProfile] = useState<Profile>({ full_name: "", job_title: "Technikus" });
  const [workshop, setWorkshop] = useState<{ id: string; name: string; role: string } | null>(null);
  const [savedCustomers, setSavedCustomers] = useState<SavedCustomer[]>([]);
  const [serviceRates, setServiceRates] = useState(defaultRates);
  const [setupRequired, setSetupRequired] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Mindegyik");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [modal, setModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [newOrder, setNewOrder] = useState({ customer: "", asset: "", category: categories[0], issue: "", technician: "", plate: "", makeModel: "", vin: "", year: "", travelKilometers: "0", travelMinutes: "0" });
  const [registrationPhoto, setRegistrationPhoto] = useState("");
  const [scanning, setScanning] = useState(false);
  const rates = serviceRates;
  canShowMoney = workshop?.role === "owner";
  travelCategoryDraft = newOrder.category;
  formEditingDraft = Boolean(editingId);

  const loadOrders = useCallback(async (workshopId: string, isOwner = false) => {
    const { data, error } = await supabase.from(isOwner ? "work_orders" : "work_orders_team").select("*").eq("workshop_id", workshopId).order("created_at", { ascending: false });
    if (error) { setLoadError(getAuthErrorMessage(error)); return; }
    setOrders((data || []).map(fromRow)); setLoadError("");
  }, []);

  useEffect(() => {
    let active = true;
    const setup = async () => {
      setLoadingData(true); setLoadError("");
      const user = session?.user;
      if (!user) return;
      const [{ data: profileData }, { data: membership, error: membershipError }] = await Promise.all([
        supabase.from("profiles").select("full_name, job_title").eq("id", user.id).maybeSingle(),
        supabase.from("workshop_members").select("workshop_id, role").eq("user_id", user.id).maybeSingle(),
      ]);
      if (!active) return;
      if (profileData) setProfile(profileData);
      if (membershipError) { setLoadError(getAuthErrorMessage(membershipError)); setLoadingData(false); return; }
      if (!membership) { setSetupRequired(true); setWorkshop(null); setLoadingData(false); return; }
      const { data: workshopData, error: workshopError } = await supabase.from("workshops").select("id, name").eq("id", membership.workshop_id).single();
      if (workshopError) { setLoadError(getAuthErrorMessage(workshopError)); setLoadingData(false); return; }
      if (!active) return;
      setWorkshop({ ...workshopData, role: membership.role }); setSetupRequired(false);
      const [{ data: rows, error: rowsError }, { data: customerRows, error: customersError }, { data: rateRows, error: ratesError }] = await Promise.all([
        supabase.from(membership.role === "owner" ? "work_orders" : "work_orders_team").select("*").eq("workshop_id", membership.workshop_id).order("created_at", { ascending: false }),
        supabase.from("customers").select("id, name, company_name, vehicles(id, plate, make_model, vin, year)").eq("workshop_id", membership.workshop_id).order("name"),
        membership.role === "owner" ? supabase.from("workshop_service_rates").select("category, hourly_rate").eq("workshop_id", membership.workshop_id) : Promise.resolve({ data: [], error: null }),
      ]);
      if (!active) return;
      if (rowsError) setLoadError(getAuthErrorMessage(rowsError)); else setOrders((rows || []).map(fromRow));
      if (customersError) setLoadError(getAuthErrorMessage(customersError)); else setSavedCustomers((customerRows || []) as SavedCustomer[]);
      if (ratesError) setLoadError(getAuthErrorMessage(ratesError)); else { const configured = { ...defaultRates }; (rateRows || []).forEach((row) => { configured[row.category] = Number(row.hourly_rate); }); setServiceRates(configured); }
      setLoadingData(false);
    };
    void setup();
    return () => { active = false; };
  }, [session?.user.id, reloadKey]);

  useEffect(() => {
    if (!workshop?.id) return;
    const channel = supabase.channel(`work-orders-${workshop.id}`).on("postgres_changes", { event: "*", schema: "public", table: "work_orders", filter: `workshop_id=eq.${workshop.id}` }, () => { void loadOrders(workshop.id, workshop.role === "owner"); }).subscribe();
    return () => { void supabase.removeChannel(channel); };
}, [workshop?.id, workshop?.role, loadOrders]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);

  const saveRows = async (rows: WorkOrder[]) => {
    setOrders(rows);
    const values = rows.map((order) => ({ id: order.id, workshop_id: order.workshopId, number: order.number, customer: order.customer, asset: order.asset, category: order.category, issue: order.issue, status: order.status, date: order.date, technician: order.technician, plate: order.plate || null, make_model: order.makeModel || null, vin: order.vin || null, year: order.year || null, registration_photo: order.registrationPhoto || null, elapsed_seconds: order.elapsedSeconds, manual_minutes: order.manualMinutes || 0, travel_kilometers: order.travelKilometers || 0, travel_minutes: order.travelMinutes || 0, started_at: order.startedAt ? new Date(order.startedAt).toISOString() : null, is_paused: order.isPaused, hourly_rate: order.hourlyRate, labor_cost: order.laborCost }));
    const { error } = await supabase.from("work_orders").upsert(values, { onConflict: "id" });
    if (error) { setLoadError(getAuthErrorMessage(error)); if (workshop) void loadOrders(workshop.id, workshop.role === "owner"); }
  };
  const elapsedFor = (order: WorkOrder) => order.elapsedSeconds + (order.startedAt ? Math.max(0, Math.floor((now - order.startedAt) / 1000)) : 0) + (order.manualMinutes || 0) * 60;
  const count = (status: WorkOrder["status"]) => orders.filter((order) => order.status === status).length;
  const filtered = useMemo(() => orders.filter((order) => (filter === "Mindegyik" || order.status === filter) && `${order.number} ${order.customer} ${order.asset} ${order.issue} ${order.plate}`.toLowerCase().includes(query.toLowerCase())), [orders, filter, query]);

  const scanRegistration = async (file?: File) => {
    if (!file) return;
    const image = new Image(); const source = URL.createObjectURL(file); image.src = source;
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("A kép nem olvasható.")); });
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height)); const canvas = document.createElement("canvas"); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale); canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL("image/jpeg", 0.72); URL.revokeObjectURL(source); setRegistrationPhoto(photo); setScanning(true); setMessage("A forgalmi adatainak felismerése folyamatban…");
    try {
      const text = (await recognize(photo, "eng")).data.text; const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
      const field = (code: string) => lines.find((line) => new RegExp(`^${code}\\s*[:.]?`, "i").test(line))?.replace(new RegExp(`^${code}\\s*[:.]?\\s*`, "i"), "").trim() || "";
      const plate = text.match(/\b[A-Z]{3}[- ]?\d{3}\b/i)?.[0]?.replace(/\s/g, "").toUpperCase() || ""; const vin = text.match(/\b[A-HJ-NPR-Z0-9]{17}\b/i)?.[0]?.toUpperCase() || ""; const makeModel = [field("D\\.1"), field("D\\.2")].filter(Boolean).join(" "); const year = text.match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
      setNewOrder((current) => ({ ...current, plate: plate || current.plate, vin: vin || current.vin, makeModel: makeModel || current.makeModel, year: year || current.year, asset: [makeModel || current.makeModel, plate || current.plate].filter(Boolean).join(" · ") || current.asset })); setMessage(plate || vin || makeModel ? "Ellenőrizd a felismert adatokat." : "Nem sikerült felismerni az adatokat; írd be kézzel.");
    } catch { setMessage("A felismerés nem sikerült; írd be az adatokat kézzel."); } finally { setScanning(false); }
  };

  const resetForm = () => { const options = savedCustomers.map((customer, index) => `${index + 1}. ${customer.company_name ? `${customer.company_name} — ` : ""}${customer.name}`).join("\n"); const choice = savedCustomers.length ? window.prompt(`Válassz mentett ügyfelet a sorszám megadásával, vagy hagyd üresen kézi megadáshoz:\n${options}`) : null; const customer = choice ? savedCustomers[Number(choice) - 1] : undefined; const vehicleChoice = customer?.vehicles.length ? window.prompt(`Válassz járművet a sorszámával:\n${customer.vehicles.map((v, index) => `${index + 1}. ${v.plate || "Rendszám nélkül"} ${v.make_model || ""}`).join("\n")}`) : null; const selectedVehicle = vehicleChoice && customer ? customer.vehicles[Number(vehicleChoice) - 1] : undefined; travelKilometersDraft = 0; travelMinutesDraft = 0; setNewOrder({ customer: customer?.company_name || customer?.name || "", asset: selectedVehicle ? [selectedVehicle.make_model, selectedVehicle.plate].filter(Boolean).join(" · ") : "", category: categories[0], issue: "", technician: profile.full_name || "", plate: selectedVehicle?.plate || "", makeModel: selectedVehicle?.make_model || "", vin: selectedVehicle?.vin || "", year: selectedVehicle?.year || "", travelKilometers: "0", travelMinutes: "0" }); setRegistrationPhoto(""); setMessage(""); setEditingId(null); };
  const openEdit = (order: WorkOrder) => { travelKilometersDraft = order.travelKilometers; travelMinutesDraft = order.travelMinutes; setEditingId(order.id); setNewOrder({ customer: order.customer, asset: order.asset, category: order.category, issue: order.issue, technician: order.technician, plate: order.plate, makeModel: order.makeModel, vin: order.vin, year: order.year, travelKilometers: String(order.travelKilometers), travelMinutes: String(order.travelMinutes) }); setRegistrationPhoto(order.registrationPhoto); setMessage(""); setModal(true); };
  const submitOrder = async (event: React.FormEvent) => {
    event.preventDefault(); if (!workshop) return; setSaving(true); setMessage("");
    const formData = new FormData(event.currentTarget as HTMLFormElement);
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.value === "delete" && editingId) {
      const order = orders.find((item) => item.id === editingId);
      const deleted = order ? await deleteWorkOrder(order) : false;
      setSaving(false);
      if (deleted) { setModal(false); resetForm(); }
      return;
    }
    const travelKilometers = Math.max(0, Number(formData.get("travelKilometers")) || 0);
    const travelMinutes = Math.max(0, Math.floor(Number(formData.get("travelMinutes")) || 0));
    if (editingId) {
      const current = orders.find((order) => order.id === editingId); if (!current) return;
      await saveRows(orders.map((order) => order.id === editingId ? { ...order, ...newOrder, travelKilometers, travelMinutes, registrationPhoto } : order));
    } else {
      const { data: number, error: numberError } = await supabase.rpc("next_work_order_number", { p_workshop_id: workshop.id });
      if (numberError || !number) { setLoadError(numberError ? getAuthErrorMessage(numberError) : "Nem sikerült munkalapszámot kérni."); setSaving(false); return; }
      const order: WorkOrder = { id: crypto.randomUUID(), number, workshopId: workshop.id, ...newOrder, travelKilometers, travelMinutes, registrationPhoto, status: "Várakozik", date: new Date().toLocaleString("hu-HU", { dateStyle: "short", timeStyle: "short" }), elapsedSeconds: 0, manualMinutes: 0, startedAt: null, isPaused: false, hourlyRate: null, laborCost: null };
      await saveRows([order, ...orders]);
    }
    setSaving(false); setModal(false); resetForm();
  };
  const toggleTimer = (id: string) => void saveRows(orders.map((order) => {
    if (order.id !== id || order.status === "Elkészült") return order;
    if (order.startedAt) return { ...order, status: "Várakozik", elapsedSeconds: elapsedFor(order) - (order.manualMinutes || 0) * 60, startedAt: null, isPaused: true };
    return { ...order, status: "Folyamatban", startedAt: now, isPaused: false, hourlyRate: order.hourlyRate || serviceRates[order.category] || serviceRates["Autószerviz"] };
  }));
  const closeTimer = (id: string) => void saveRows(orders.map((order) => {
    if (order.id !== id) return order; const seconds = elapsedFor(order); const rate = order.hourlyRate || serviceRates[order.category] || serviceRates["Autószerviz"];
    return { ...order, status: "Elkészült", elapsedSeconds: seconds - (order.manualMinutes || 0) * 60, startedAt: null, isPaused: false, hourlyRate: rate, laborCost: seconds / 3600 * rate };
  }));
  const deleteWorkOrder = async (order: WorkOrder): Promise<boolean> => {
    if (!window.confirm(`Biztosan törlöd a(z) ${order.number} munkalapot? Ez a művelet nem vonható vissza.`)) return false;
    const { error } = await supabase.from("work_orders").delete().eq("id", order.id);
    if (error) { setLoadError(getAuthErrorMessage(error)); return false; }
    setOrders((current) => current.filter((item) => item.id !== order.id));
    return true;
  };
  const createInvite = async () => {
    if (!workshop || !["owner", "manager"].includes(workshop.role)) return;
    const { data, error } = await supabase.rpc("create_workshop_invite", { p_workshop_id: workshop.id });
    if (error) { setLoadError(getAuthErrorMessage(error)); return; } setInviteCode(data || "");
  };
  const signOut = async () => { await supabase.auth.signOut(); };

  if (loadingData) return <main className="min-h-screen grid place-items-center bg-[#f7f7f4] text-sm text-[#52615b]">Műhelyadatok betöltése…</main>;
  if (setupRequired && session?.user) return <WorkspaceSetup user={session.user} onComplete={() => setReloadKey((key) => key + 1)} />;

  return <div className="min-h-screen bg-[#f7f7f4] text-[#202b2a]">
    <aside className={`fixed inset-y-0 left-0 z-30 flex w-[248px] flex-col overflow-y-auto border-r border-[#e9e9e3] bg-white px-5 py-6 transition-transform lg:translate-x-0 ${mobileMenu ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="mb-10 flex items-center gap-3 px-1"><img src="/regotech-logo.jpeg" alt="RegoTech Garage" className="h-12 w-12 rounded-[14px] object-cover"/><div><div className="text-[15px] font-extrabold tracking-[-.4px]">RegoTech <span className="text-[#0f766e]">Garage</span></div><div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[1.4px] text-[#89928f]">Szervizkezelő</div></div></div>
      <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[1.5px] text-[#9aa19e]">Munkaterület</div><div className="flex items-center gap-3 rounded-xl bg-[#e8f3f0] px-3 py-3 text-[13px] font-bold text-[#0f766e]"><ClipboardList size={17}/> Munkalapok <span className="ml-auto rounded-md bg-white px-2 py-0.5 text-[11px]">{orders.length}</span></div><Link to="/customers" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><UsersRound size={17}/> Ügyfelek</Link><Link to="/vehicles" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><CarFront size={17}/> Gépjárművek</Link><Link to="/appointments" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><Clock3 size={17}/> Időpontok</Link><Link to="/inspection-reminders" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><CalendarClock size={17}/> Műszaki érvényesség</Link><Link to="/work-order-assets" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><Wrench size={17}/> Fotók és alkatrészek</Link><Link to="/inventory" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><PackagePlus size={17}/> Alkatrészkészlet</Link><Link to="/completed-work-orders" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><ClipboardList size={17}/> Lezárt munkalapok</Link><Link to="/manual-work-time" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><Clock3 size={17}/> Munkaidő / munkadíj</Link><Link to="/service-rates" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><Settings2 size={17}/> Óradíjak</Link>
      <div className="mb-2 mt-8 px-3 text-[10px] font-bold uppercase tracking-[1.5px] text-[#9aa19e]">Szerviztípusok</div>{categories.map((category, i) => <button key={category} onClick={() => { setFilter("Mindegyik"); setQuery(category === categories[0] ? "" : category === categories[1] ? "munkagép" : "műanyag"); }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-[#68716e] hover:bg-[#f5f6f3]"><span className={`h-2 w-2 rounded-full ${["bg-[#0f766e]", "bg-[#e7a447]", "bg-[#8393aa]"][i]}`}/>{category}</button>)}
      <div className="mt-auto rounded-2xl bg-[#f5f6f2] p-4"><div className="mb-2 flex items-center gap-2 text-[12px] font-bold"><Sparkles size={15} className="text-[#0f766e]"/>{workshop?.name || "Műhely"}</div><p className="text-[11px] leading-[1.6] text-[#78817e]">A munkalapok valós időben szinkronizálódnak a műhely tagjai között.</p></div>
      <div className="mt-5 flex items-center gap-3 border-t border-[#ededE8] pt-5"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#dbe9e4] text-[12px] font-bold text-[#0f766e]">{profile.full_name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() || "RG"}</div><div className="min-w-0 flex-1"><div className="truncate text-[12px] font-bold">{profile.full_name || session?.user.email}</div><div className="mt-0.5 truncate text-[10px] text-[#89928f]">{profile.job_title} · {workshop?.role}</div></div><button onClick={signOut} title="Kijelentkezés" className="rounded-lg p-2 text-[#78817e] hover:bg-[#edf0eb]"><LogOut size={15}/></button></div>
    </aside>
    {mobileMenu && <button aria-label="Menü bezárása" onClick={() => setMobileMenu(false)} className="fixed inset-0 z-20 bg-black/20 lg:hidden"/>}
    <main className="min-h-screen lg:ml-[248px]">
      <header className="sticky top-0 z-10 flex h-[68px] items-center justify-between border-b border-[#e9e9e3] bg-[#f7f7f4]/95 px-5 backdrop-blur md:px-9"><div className="flex items-center gap-3"><button className="rounded-lg p-2 hover:bg-[#eceee9] lg:hidden" onClick={() => setMobileMenu(true)}><Menu size={19}/></button><span className="text-[12px] text-[#89928f]">{workshop?.name}</span><span className="text-[#c0c5bf]">/</span><span className="text-[12px] font-semibold">Munkalapok</span></div><div className="flex items-center gap-2">{(workshop?.role === "owner" || workshop?.role === "manager") && <button onClick={() => void createInvite()} className="hidden h-9 items-center gap-2 rounded-xl border border-[#dce8e2] bg-white px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#f2f8f5] sm:flex"><UsersRound size={15}/>Csapattag meghívása</button>}<span className="hidden items-center gap-2 rounded-full border border-[#e7e9e3] bg-white px-3 py-1.5 text-[11px] font-medium text-[#68716e] sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-[#42a77a]"/>Műhely online</span><button aria-label="Értesítések" className="relative rounded-xl border border-[#e7e9e3] bg-white p-2.5 text-[#68716e]"><Bell size={16}/></button></div></header>
      <div className="mx-auto max-w-[1320px] px-5 pb-12 pt-8 md:px-9 md:pt-10">
        {loadError && <div role="alert" className="mb-4 rounded-xl border border-[#efcdc6] bg-[#fff4f1] px-4 py-3 text-[12px] text-[#984e43]">{loadError}</div>}
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[1.5px] text-[#0f766e]"><Activity size={14}/> Szerviz áttekintő</div><h1 className="text-[28px] font-bold tracking-[-1.2px] md:text-[34px]">Munkalapok <span className="ml-1 align-middle text-[14px] font-semibold tracking-normal text-[#9aa19e]">{orders.length}</span></h1><p className="mt-1.5 text-[13px] text-[#7c8581]">Kövesd a javításokat, tartsd kézben a napi munkát.</p></div><div className="flex gap-2"><button onClick={() => void createInvite()} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-[#dce8e2] bg-white px-4 text-[11px] font-bold text-[#0f766e] sm:hidden"><UsersRound size={15}/></button><button onClick={() => { resetForm(); setModal(true); }} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-5 text-[13px] font-bold text-white shadow-[0_3px_8px_rgba(15,118,110,.18)] hover:bg-[#0b625c]"><Plus size={17}/> Új munkalap</button></div></div>
        <section className="relative mt-7 min-h-[220px] overflow-hidden rounded-[24px] bg-[#102522] text-white md:min-h-[270px]"><img src="https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1600&q=85" alt="BMW sportlimuzin a műhelyben" className="absolute inset-0 h-full w-full object-cover object-center opacity-55"/><div className="absolute inset-0 bg-gradient-to-r from-[#102522]/95 via-[#102522]/65 to-transparent"/><div className="relative flex min-h-[220px] max-w-[620px] flex-col justify-center p-6 md:min-h-[270px] md:p-10"><span className="mb-3 inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[1.4px] text-[#c8e5dc]"><CarFront size={13}/> Precíz munka. Erős gépek.</span><h2 className="text-[26px] font-extrabold leading-tight tracking-[-.8px] md:text-[34px]">A műhelyed,<br/>egy fokkal profibban.</h2><p className="mt-3 max-w-[390px] text-[12px] leading-relaxed text-white/75">Minden javítás, ügyfél és munkaóra egy helyen — a BMW-től a munkagépekig.</p><Link to="/appointments" className="mt-5 inline-flex w-fit items-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-[11px] font-bold text-white transition hover:bg-[#13877d]">Időpontok megtekintése <ArrowDownUp size={14}/></Link></div><div className="absolute bottom-5 right-5 hidden rounded-2xl border border-white/15 bg-[#102522]/65 px-4 py-3 backdrop-blur-md md:block"><div className="text-[9px] font-bold uppercase tracking-[1.3px] text-white/60">Szerviz áttekintő</div><div className="mt-1 flex items-center gap-2 text-[12px] font-bold"><span className="h-2 w-2 rounded-full bg-[#70d6a5]"/>{orders.length} aktív munkalap</div></div></section>
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3"><Stat icon={<Layers3 size={17}/>} label="Összes munkalap" value={orders.length} color="teal" note="Minden rögzített munka"/><Stat icon={<Clock3 size={17}/>} label="Folyamatban" value={count("Folyamatban")} color="amber" note="Aktív javítás a műhelyben"/><Stat icon={<Check size={17}/>} label="Elkészült" value={count("Elkészült")} color="blue" note="Lezárt munkalapok"/></div>
        <section className="mt-8 overflow-hidden rounded-[20px] border border-[#e9e9e3] bg-white shadow-[0_2px_8px_rgba(35,47,43,.025)]"><div className="flex flex-col justify-between gap-4 border-b border-[#efefeb] px-5 py-5 md:flex-row md:items-center md:px-6"><div><h2 className="text-[15px] font-bold">Műhely munkalapjai</h2><p className="mt-1 text-[11px] text-[#89928f]">Valós időben szinkronizálva</p></div><div className="flex flex-col gap-2 sm:flex-row"><label className="flex h-10 items-center gap-2.5 rounded-xl border border-[#e8e9e4] bg-[#fbfbf9] px-3 sm:w-[230px]"><Search size={15} className="text-[#9aa19e]"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Keresés munkalapok között" className="w-full bg-transparent text-[11px] outline-none placeholder:text-[#a2a8a4]"/></label><label className="flex h-10 items-center gap-2 rounded-xl border border-[#e8e9e4] bg-[#fbfbf9] px-3"><SlidersHorizontal size={14} className="text-[#89928f]"/><select value={filter} onChange={(e) => setFilter(e.target.value)} className="min-w-[110px] appearance-none bg-transparent text-[11px] font-semibold outline-none"><option>Mindegyik</option><option>Folyamatban</option><option>Várakozik</option><option>Elkészült</option></select><ChevronDown size={13} className="text-[#89928f]"/></label></div></div>
          <div className="hidden grid-cols-[1.05fr_1.7fr_1fr_1.25fr_.7fr] gap-3 bg-[#fbfbf9] px-6 py-3 text-[9px] font-bold uppercase tracking-[1.25px] text-[#979f9c] md:grid"><span>Munkalap</span><span>Ügyfél / jármű</span><span>Szerviztípus</span><span>Státusz</span><span>Frissítve</span></div>
          <div>{filtered.map((order) => <div key={order.id} className="grid grid-cols-1 gap-3 border-t border-[#f0f0ec] px-5 py-4 hover:bg-[#fdfdfb] md:grid-cols-[1.05fr_1.7fr_1fr_1.25fr_.7fr] md:items-center md:gap-3 md:px-6"><div className="flex items-center justify-between md:block"><div><div className="text-[11px] font-bold text-[#3b4945]">{order.number}</div><div className="mt-1 text-[10px] text-[#929a96] md:hidden">{order.date}</div></div><span className={`rounded-full px-2.5 py-1 text-[9px] font-bold md:hidden ${statusStyles[order.status]}`}>{order.status}</span><button onClick={() => openEdit(order)} title="Munkalap szerkesztése" aria-label={`${order.number} munkalap szerkesztése`} className="rounded-lg p-2 text-[#0f766e] hover:bg-[#e8f3f0]"><Pencil size={15}/></button></div><div className="flex min-w-0 items-center gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f1f4ef] text-[#66766f]">{order.category === "Munkagépszerviz" ? <HardHat size={17}/> : order.category === "Műanyag javítás" ? <Wrench size={17}/> : <CarFront size={17}/>}</div><div className="min-w-0"><div className="truncate text-[12px] font-bold text-[#313d39]">{order.customer}</div><div className="mt-1 truncate text-[10px] text-[#8a938f]">{order.asset} · {order.issue}</div></div></div><span className="hidden truncate text-[11px] font-medium text-[#68716e] md:block">{order.category}</span><div className="hidden md:block"><span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${statusStyles[order.status]}`}>{order.status}</span></div><div className="hidden items-center gap-2 text-[10px] text-[#838d88] md:flex"><Clock3 size={13}/>{order.date}</div><div className="-mt-1 text-[10px] text-[#8a938f] md:hidden">{order.category} · {order.issue}</div><div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f7f8f5] px-3 py-2 md:col-span-5"><div className="flex items-center gap-2 text-[11px] font-semibold text-[#52615b]"><Clock3 size={14} className="text-[#0f766e]"/><span>{formatDuration(elapsedFor(order))}</span>{order.status === "Elkészült" && <span className="ml-1 text-[#0f766e]">· Munkadíj: {currency(order.laborCost || 0)}</span>}{order.status !== "Elkészült" && <span className="text-[10px] font-normal text-[#89928f]">{currency(order.hourlyRate || rates[order.category] || rates["Autószerviz"])} / óra</span>}</div>{order.status !== "Elkészült" && <div className="flex gap-2"><button onClick={() => toggleTimer(order.id)} className="flex h-8 items-center gap-1.5 rounded-lg border border-[#dce8e2] bg-white px-3 text-[10px] font-bold text-[#0f766e] hover:bg-[#e8f3f0]">{order.startedAt ? <Pause size={13}/> : <Play size={13}/>} {order.startedAt ? "Szünet" : order.isPaused || order.elapsedSeconds > 0 ? "Folytatás" : "Indítás"}</button>{(order.startedAt || order.isPaused || order.elapsedSeconds > 0) && <button onClick={() => closeTimer(order.id)} className="flex h-8 items-center gap-1.5 rounded-lg bg-[#0f766e] px-3 text-[10px] font-bold text-white hover:bg-[#0b625c]"><CircleStop size={13}/>Lezárás</button>}</div>}</div></div>)}</div>
          {filtered.length === 0 && <div className="px-6 py-14 text-center"><div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8f3f0] text-[#0f766e]"><Wrench size={20}/></div><p className="text-[13px] font-bold">{orders.length === 0 ? "Még nincs munkalap" : "Nincs ilyen munkalap"}</p><p className="mt-1 text-[11px] text-[#89928f]">{orders.length === 0 ? "Az első munkalap rögzítéséhez válaszd az Új munkalap lehetőséget." : "Próbálj más keresést vagy szűrőt."}</p></div>}
          <div className="flex items-center justify-between border-t border-[#efefeb] px-5 py-3.5 text-[10px] text-[#929a96] md:px-6"><span>{filtered.length} munkalap megjelenítve</span><span className="hidden items-center gap-1.5 sm:flex"><ArrowDownUp size={12}/> Legutóbbi elöl</span></div>
        </section>
        <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#ecece6] bg-[#f2f2ed] px-4 py-3 text-[10px] leading-relaxed text-[#78817d]"><Sparkles size={14} className="mt-0.5 shrink-0 text-[#0f766e]"/><span>A munkalapok és időmérések a műhely bejelentkezett tagjai között azonnal szinkronizálódnak.</span></div>
      </div>
    </main>
    {modal && <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#162522]/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) { setModal(false); resetForm(); } }}><form onSubmit={submitOrder} className="max-h-[95vh] w-full max-w-[540px] overflow-y-auto rounded-t-[24px] border border-[#e9e9e3] bg-white p-6 shadow-2xl sm:rounded-[24px] sm:p-8"><div className="mb-6 flex items-start justify-between"><div><div className="mb-1.5 text-[10px] font-bold uppercase tracking-[1.3px] text-[#0f766e]">{editingId ? "Munkalap módosítása" : "Új bejegyzés"}</div><h2 className="text-[22px] font-bold">{editingId ? `${orders.find((order) => order.id === editingId)?.number} szerkesztése` : "Munkalap felvétele"}</h2><p className="mt-1 text-[12px] text-[#89928f]">{editingId ? "Módosítsd a munkalap adatait." : "Töltsd ki a javítás alapadatait."}</p></div><button type="button" onClick={() => { setModal(false); resetForm(); }} className="rounded-xl p-2 text-[#89928f] hover:bg-[#f4f5f1]"><X size={18}/></button></div><div className="grid gap-4 sm:grid-cols-2"><div className="sm:col-span-2 rounded-2xl border border-dashed border-[#b8d5cc] bg-[#f5faf8] p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-center"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e2f2ed] text-[#0f766e]"><CarFront size={19}/></div><div className="flex-1"><div className="text-[12px] font-bold">Forgalmi engedély</div><div className="mt-1 text-[10px] text-[#79857f]">Fotózd le vagy töltsd fel; a kép feldolgozása az eszközödön történik.</div></div><label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d9e8e2] bg-white px-4 text-[11px] font-bold text-[#0f766e]"><Plus size={14}/>Fotó készítése / feltöltése<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => { void scanRegistration(event.target.files?.[0]); event.currentTarget.value = ""; }}/></label></div>{registrationPhoto && <div className="mt-3 flex items-center gap-3"><img src={registrationPhoto} alt="Forgalmi engedély" className="h-14 w-20 rounded-lg border object-cover"/><button type="button" onClick={() => setRegistrationPhoto("")} className="text-[10px] font-semibold text-[#9b554f]">Fotó eltávolítása</button></div>}{message && <p className="mt-3 text-[10px] text-[#0f766e]">{scanning ? "⏳ " : "✓ "}{message}</p>}</div><Field label="Ügyfél neve"><input required value={newOrder.customer} onChange={(event) => setNewOrder({ ...newOrder, customer: event.target.value })} className={inputClass}/></Field><Field label="Jármű / berendezés"><input required value={newOrder.asset} onChange={(event) => setNewOrder({ ...newOrder, asset: event.target.value })} className={inputClass}/></Field><Field label="Rendszám"><input value={newOrder.plate} onChange={(event) => setNewOrder({ ...newOrder, plate: event.target.value.toUpperCase() })} className={inputClass}/></Field><Field label="Márka és típus"><input value={newOrder.makeModel} onChange={(event) => setNewOrder({ ...newOrder, makeModel: event.target.value })} className={inputClass}/></Field><Field label="Alvázszám"><input value={newOrder.vin} onChange={(event) => setNewOrder({ ...newOrder, vin: event.target.value.toUpperCase() })} className={inputClass}/></Field><Field label="Gyártási év"><input inputMode="numeric" value={newOrder.year} onChange={(event) => setNewOrder({ ...newOrder, year: event.target.value })} className={inputClass}/></Field><Field label="Szerviztípus"><select value={newOrder.category} onChange={(event) => setNewOrder({ ...newOrder, category: event.target.value })} className={inputClass}>{categories.map((category) => <option key={category}>{category}</option>)}</select></Field><Field label="Felelős technikus"><input required value={newOrder.technician} onChange={(event) => setNewOrder({ ...newOrder, technician: event.target.value })} className={inputClass}/></Field><div className="sm:col-span-2"><Field label="Hiba / elvégzendő munka"><textarea required value={newOrder.issue} onChange={(event) => setNewOrder({ ...newOrder, issue: event.target.value })} rows={3} className={`${inputClass} resize-none`}/></Field></div></div>{message && !scanning && message.includes("hiba") && <p role="alert" className="mt-3 text-[11px] text-[#984e43]">{message}</p>}<div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => { setModal(false); resetForm(); }} className="h-11 rounded-xl border px-5 text-[12px] font-semibold text-[#68716e]">Mégse</button><button disabled={saving || scanning} type="submit" className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-5 text-[12px] font-bold text-white disabled:opacity-60">{saving ? "Mentés…" : editingId ? "Változtatások mentése" : "Munkalap létrehozása"}</button></div></form></div>}
    {inviteCode && <div className="fixed inset-0 z-50 grid place-items-center bg-[#162522]/40 p-4"><section className="w-full max-w-[390px] rounded-[22px] bg-white p-6 text-center shadow-xl"><div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8f3f0] text-[#0f766e]"><UsersRound size={20}/></div><h2 className="text-[18px] font-bold">Műhelymeghívó</h2><p className="mt-2 text-[11px] leading-relaxed text-[#78817e]">Oszd meg ezt a kódot a csapattaggal. A regisztráció után ezzel csatlakozhat a műhelyhez.</p><div className="my-5 rounded-xl bg-[#f5f7f3] py-4 font-mono text-[24px] font-bold tracking-[5px] text-[#0f766e]">{inviteCode}</div><div className="flex gap-2"><button onClick={() => { void navigator.clipboard.writeText(inviteCode); }} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0f766e] text-[11px] font-bold text-white"><Copy size={14}/>Kód másolása</button><button onClick={() => setInviteCode("")} className="h-10 rounded-xl border px-4 text-[11px] font-semibold">Bezárás</button></div></section></div>}
  </div>;
}

const inputClass = "mt-1.5 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 py-3 text-[12px] text-[#283632] outline-none transition placeholder:text-[#a6ada8] focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/10";
let travelKilometersDraft = 0;
let travelMinutesDraft = 0;
let travelCategoryDraft = "";
let formEditingDraft = false;
function Field({ label, children }: { label: string; children: React.ReactNode }) { if (label === "Hiba / elvégzendő munka") return <div><label className="block text-[11px] font-semibold text-[#58625e]">{label}{children}</label>{travelCategoryDraft === "Munkagépszerviz" && <div className="mt-3 grid grid-cols-2 gap-3"><label className="text-[11px] font-semibold text-[#58625e]">Megtett út (km)<input name="travelKilometers" type="number" min="0" step="0.1" defaultValue={travelKilometersDraft} className={inputClass}/></label><label className="text-[11px] font-semibold text-[#58625e]">Utazási idő (perc)<input name="travelMinutes" type="number" min="0" step="1" defaultValue={travelMinutesDraft} className={inputClass}/></label></div>}{formEditingDraft && <button type="submit" name="action" value="delete" className="mt-3 inline-flex h-9 items-center gap-2 rounded-xl border border-[#f0d7d2] px-3 text-[11px] font-bold text-[#a64f43] hover:bg-[#fff4f1]"><Trash2 size={14}/>Munkalap törlése</button>}</div>; return <label className="block text-[11px] font-semibold text-[#58625e]">{label}{children}</label>; }
function Stat({ icon, label, value, color, note }: { icon: React.ReactNode; label: string; value: number; color: string; note: string }) { const shades: Record<string, string> = { teal: "bg-[#e6f3ef] text-[#0f766e]", amber: "bg-[#fff1dc] text-[#b77b2d]", blue: "bg-[#e9edf4] text-[#62738d]" }; return <div className="rounded-[18px] border border-[#e9e9e3] bg-white p-4 md:p-5"><div className="flex items-center justify-between"><span className="text-[11px] font-semibold text-[#7b8580]">{label}</span><span className={`flex h-8 w-8 items-center justify-center rounded-xl ${shades[color]}`}>{icon}</span></div><div className="mt-3 flex items-end justify-between"><span className="text-[27px] font-bold leading-none tracking-[-1px]">{value}</span><span className="hidden text-[10px] text-[#9aa19e] sm:block">{note}</span></div></div>; }
