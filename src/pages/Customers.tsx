import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CarFront, Plus, Search, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";

type Vehicle = { id: string; plate: string | null; make_model: string | null; vin: string | null; year: string | null; inspection_expires_on: string | null };
type Customer = { id: string; customer_type: "individual" | "company"; name: string; company_name: string | null; tax_number: string | null; phone: string | null; email: string | null; vehicles: Vehicle[] };
type CustomerForm = { name: string; company_name: string; tax_number: string; phone: string; email: string };
const blankForm: CustomerForm = { name: "", company_name: "", tax_number: "", phone: "", email: "" };
const input = "mt-1.5 w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 py-3 text-[12px] outline-none focus:border-[#0f766e]";

export default function Customers() {
  const { session } = useSessionContext();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [workshopId, setWorkshopId] = useState("");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [customerType, setCustomerType] = useState<"individual" | "company">("individual");
  const [form, setForm] = useState<CustomerForm>(blankForm);
  const [vehicle, setVehicle] = useState({ plate: "", make_model: "", vin: "", year: "" });

  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const { data: membership, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
    if (memberError) { setError(getAuthErrorMessage(memberError)); return; }
    if (!membership) return;
    setWorkshopId(membership.workshop_id);
    const { data, error: loadError } = await supabase.from("customers").select("*, vehicles(*)").eq("workshop_id", membership.workshop_id).order("name");
    if (loadError) setError(getAuthErrorMessage(loadError)); else setCustomers((data || []) as Customer[]);
  }, [session?.user.id]);
  useEffect(() => { void load(); }, [load]);

  const closeForm = () => { setModal(false); setError(""); setForm(blankForm); setVehicle({ plate: "", make_model: "", vin: "", year: "" }); setCustomerType("individual"); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!workshopId) return;
    setSaving(true); setError("");
    const displayName = customerType === "company" ? form.name.trim() || form.company_name.trim() : form.name.trim();
    const { data, error: customerError } = await supabase.from("customers").insert({
      workshop_id: workshopId,
      customer_type: customerType,
      name: displayName,
      company_name: customerType === "company" ? form.company_name.trim() : null,
      tax_number: customerType === "company" ? form.tax_number.trim() : null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
    }).select("id").single();
    if (customerError) { setError(getAuthErrorMessage(customerError)); setSaving(false); return; }
    if (vehicle.plate || vehicle.make_model || vehicle.vin || vehicle.year) {
      const { error: vehicleError } = await supabase.from("vehicles").insert({ customer_id: data.id, plate: vehicle.plate.trim().toUpperCase() || null, make_model: vehicle.make_model.trim() || null, vin: vehicle.vin.trim().toUpperCase() || null, year: vehicle.year.trim() || null });
      if (vehicleError) { setError(getAuthErrorMessage(vehicleError)); setSaving(false); return; }
    }
    setSaving(false); closeForm(); await load();
  };

  const addVehicle = async (customerId: string) => {
    const plate = window.prompt("Rendszám"); if (plate === null) return;
    const makeModel = window.prompt("Márka és típus"); if (makeModel === null) return;
    const vin = window.prompt("Alvázszám") || "";
    const year = window.prompt("Gyártási év") || "";
    const { error: insertError } = await supabase.from("vehicles").insert({ customer_id: customerId, plate: plate.trim().toUpperCase() || null, make_model: makeModel.trim() || null, vin: vin.trim().toUpperCase() || null, year: year.trim() || null });
    if (insertError) setError(getAuthErrorMessage(insertError)); else await load();
  };
  const shown = customers.filter((customer) => `${customer.name} ${customer.company_name || ""} ${customer.tax_number || ""} ${customer.phone || ""} ${customer.email || ""} ${customer.vehicles.map((v) => `${v.plate || ""} ${v.make_model || ""}`).join(" ")}`.toLowerCase().includes(query.toLowerCase()));

  return <div className="min-h-screen bg-[#f7f7f4] text-[#202b2a]">
    <aside className="fixed inset-y-0 left-0 hidden w-[248px] flex-col border-r border-[#e9e9e3] bg-white px-5 py-6 lg:flex"><Link to="/" className="mb-10 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#0f766e] text-white"><CarFront size={21}/></div><div className="text-[15px] font-extrabold">RegoTech <span className="text-[#0f766e]">Garage</span></div></Link><Link to="/" className="flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold text-[#68716e] hover:bg-[#f5f6f3]"><ArrowLeft size={17}/> Munkalapok</Link><div className="mt-1 flex items-center gap-3 rounded-xl bg-[#e8f3f0] px-3 py-3 text-[13px] font-bold text-[#0f766e]"><UserRound size={17}/> Ügyfelek <span className="ml-auto rounded-md bg-white px-2 py-0.5 text-[11px]">{customers.length}</span></div></aside>
    <main className="mx-auto max-w-[1100px] px-5 pb-12 pt-7 lg:ml-[248px] lg:px-9 lg:pt-10"><Link to="/" className="mb-7 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e] lg:hidden"><ArrowLeft size={16}/> Munkalapok</Link><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><div className="mb-2 text-[11px] font-bold uppercase tracking-[1.4px] text-[#0f766e]">Ügyféladatbázis</div><h1 className="text-[30px] font-bold tracking-[-1px]">Ügyfelek <span className="text-[15px] text-[#9aa19e]">{customers.length}</span></h1><p className="mt-1 text-[13px] text-[#7c8581]">Ügyféladatok és a hozzájuk tartozó járművek egy helyen.</p></div><button onClick={() => { setError(""); setModal(true); }} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-5 text-[13px] font-bold text-white hover:bg-[#0b625c]"><Plus size={17}/> Új ügyfél</button></div>{error && !modal && <div role="alert" className="mt-5 rounded-xl border border-[#efcdc6] bg-[#fff4f1] px-4 py-3 text-[12px] text-[#984e43]">{error}</div>}<label className="mt-7 flex h-11 max-w-[420px] items-center gap-2.5 rounded-xl border border-[#e8e9e4] bg-white px-3"><Search size={16} className="text-[#9aa19e]"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Keresés név, cég vagy rendszám alapján" className="w-full bg-transparent text-[12px] outline-none"/></label><div className="mt-5 grid gap-3">{shown.map((customer) => <section key={customer.id} className="rounded-[18px] border border-[#e9e9e3] bg-white p-5 md:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="mb-1 text-[9px] font-bold uppercase tracking-[1px] text-[#89928f]">{customer.customer_type === "company" ? "Céges ügyfél" : "Magánszemély"}</div><h2 className="text-[16px] font-bold">{customer.company_name || customer.name}</h2>{customer.company_name && <><p className="mt-1 text-[11px] text-[#58625e]">Kapcsolattartó: {customer.name}</p><p className="mt-1 text-[11px] font-semibold text-[#0f766e]">{customer.tax_number ? `Adószám: ${customer.tax_number}` : "Adószám nincs megadva"}</p></>}<p className="mt-1 text-[11px] text-[#78817e]">{[customer.phone, customer.email].filter(Boolean).join(" · ") || "Nincs megadva elérhetőség"}</p></div><button onClick={() => void addVehicle(customer.id)} className="flex h-9 items-center gap-1.5 rounded-xl border border-[#dce8e2] px-3 text-[11px] font-bold text-[#0f766e] hover:bg-[#f2f8f5]"><Plus size={14}/> Jármű hozzáadása</button></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{customer.vehicles.map((v) => <div key={v.id} className="flex items-center gap-3 rounded-xl bg-[#f7f8f5] p-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-[#e6f3ef] text-[#0f766e]"><CarFront size={17}/></div><div className="min-w-0"><div className="text-[12px] font-bold">{v.plate || "Rendszám nélkül"} <span className="font-medium text-[#68716e]">{v.make_model}</span></div><div className="mt-1 truncate text-[10px] text-[#89928f]">{[v.vin && `Alvázszám: ${v.vin}`, v.year && `Évjárat: ${v.year}`].filter(Boolean).join(" · ") || "További járműadat nincs"}</div></div></div>)}{customer.vehicles.length === 0 && <p className="rounded-xl bg-[#f7f8f5] px-4 py-3 text-[11px] text-[#89928f]">Még nincs jármű felvéve.</p>}</div></section>)}{shown.length === 0 && <div className="rounded-[18px] border border-dashed border-[#d9ded8] bg-white px-5 py-14 text-center"><div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-[#e8f3f0] text-[#0f766e]"><UserRound size={19}/></div><p className="text-[13px] font-bold">{customers.length ? "Nincs ilyen ügyfél" : "Még nincs ügyfél"}</p><p className="mt-1 text-[11px] text-[#89928f]">Rögzíts ügyfelet, majd adj hozzá akár több járművet.</p></div>}</div></main>
    {modal && <div className="fixed inset-0 z-40 grid place-items-end bg-[#162522]/40 p-0 backdrop-blur-[2px] sm:place-items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) closeForm(); }}><form onSubmit={save} className="max-h-[95vh] w-full max-w-[520px] overflow-y-auto rounded-t-[24px] bg-white p-6 shadow-2xl sm:rounded-[24px] sm:p-8"><div className="mb-6 flex justify-between"><div><div className="text-[10px] font-bold uppercase tracking-[1.3px] text-[#0f766e]">Ügyfél és jármű</div><h2 className="mt-1 text-[21px] font-bold">Új ügyfél felvétele</h2></div><button type="button" onClick={closeForm} className="rounded-xl p-2 text-[#89928f] hover:bg-[#f4f5f1]"><X size={18}/></button></div><fieldset><legend className="mb-2 text-[11px] font-bold text-[#58625e]">Milyen típusú ügyfél?</legend><div className="grid grid-cols-2 gap-2"><label className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-[12px] font-semibold ${customerType === "individual" ? "border-[#0f766e] bg-[#edf7f3] text-[#0f766e]" : "border-[#e6e8e2] text-[#68716e]"}`}><input type="radio" name="customerType" checked={customerType === "individual"} onChange={() => setCustomerType("individual")}/>Magánszemély</label><label className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-[12px] font-semibold ${customerType === "company" ? "border-[#0f766e] bg-[#edf7f3] text-[#0f766e]" : "border-[#e6e8e2] text-[#68716e]"}`}><input type="radio" name="customerType" checked={customerType === "company"} onChange={() => setCustomerType("company")}/>Cég</label></div></fieldset><div className="mt-4 grid gap-3 sm:grid-cols-2">{customerType === "individual" ? <Field label="Teljes név *" className="sm:col-span-2"><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} placeholder="Pl. Kovács János"/></Field> : <><Field label="Cégnév *" className="sm:col-span-2"><input required value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className={input} placeholder="A vállalkozás hivatalos neve"/></Field><Field label="Adószám *"><input required value={form.tax_number} onChange={(e) => setForm({ ...form, tax_number: e.target.value })} className={input} placeholder="Pl. 12345678-1-12"/></Field><Field label="Kapcsolattartó neve"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} placeholder="Kapcsolattartó"/></Field></>}<Field label="Telefonszám"><input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={input} placeholder="+36…"/></Field><Field label="E-mail"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={input} placeholder="nev@pelda.hu"/></Field></div><div className="my-5 border-t border-[#efefeb] pt-4"><h3 className="mb-3 text-[12px] font-bold">Első jármű <span className="font-normal text-[#89928f]">(nem kötelező)</span></h3><div className="grid gap-3 sm:grid-cols-2">{([["plate","Rendszám"],["make_model","Márka és típus"],["vin","Alvázszám"],["year","Gyártási év"]] as const).map(([key,label])=><Field key={key} label={label}><input value={vehicle[key]} onChange={(e)=>setVehicle({...vehicle,[key]:e.target.value})} className={input}/></Field>)}</div></div>{error && <p role="alert" className="mb-3 text-[11px] text-[#984e43]">{error}</p>}<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={closeForm} className="h-11 rounded-xl border px-5 text-[12px] font-semibold">Mégse</button><button disabled={saving} className="h-11 rounded-xl bg-[#0f766e] px-5 text-[12px] font-bold text-white disabled:opacity-60">{saving ? "Mentés…" : "Ügyfél mentése"}</button></div></form></div>}
  </div>;
}
function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) { return <label className={`block text-[11px] font-semibold text-[#58625e] ${className}`}>{label}{children}</label>; }
