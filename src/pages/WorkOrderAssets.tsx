import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Camera, CarFront, ImagePlus, PackagePlus, Pencil, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import { getAuthErrorMessage } from "@/lib/auth-error";
import VhcChecklist from "@/components/VhcChecklist";

type Order = { id: string; number: string; customer: string; asset: string; workshop_id: string };
type Part = { id: string; name: string; part_number: string | null; quantity: number; unit_price: number; markup_percent: number; inventory_item_id: string | null };
type Photo = { id: string; storage_path: string; url?: string };
type InventoryItem = { id: string; name: string; part_number: string | null; quantity: number; unit_price: number };
const input = "w-full rounded-xl border border-[#e6e8e2] bg-[#fbfbf9] px-3.5 py-3 text-[12px] outline-none focus:border-[#0f766e]";
const labelClass = "block text-[11px] font-semibold text-[#58625e]";
const sellUnitPrice = (part: Part) => Number(part.unit_price) * (1 + Number(part.markup_percent) / 100);

export default function WorkOrderAssets() {
  const { session } = useSessionContext();
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [workshopId, setWorkshopId] = useState("");
  const [orderId, setOrderId] = useState(() => searchParams.get("workOrder") || "");
  const [parts, setParts] = useState<Part[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [inventoryItemId, setInventoryItemId] = useState("");
  const [editingPartId, setEditingPartId] = useState("");
  const [partName, setPartName] = useState("");
  const [partNumber, setPartNumber] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0");
  const [markup, setMarkup] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadOrders = useCallback(async () => {
    if (!session?.user.id) return;
    const { data: membership, error: memberError } = await supabase.from("workshop_members").select("workshop_id").eq("user_id", session.user.id).maybeSingle();
    if (memberError) { setError(getAuthErrorMessage(memberError)); return; }
    if (!membership) return;
    setWorkshopId(membership.workshop_id);
    const [{ data, error: orderError }, { data: stock, error: stockError }] = await Promise.all([
      supabase.from("work_orders_team").select("id, number, customer, asset, workshop_id").eq("workshop_id", membership.workshop_id).order("created_at", { ascending: false }),
      supabase.from("inventory_items").select("id, name, part_number, quantity, unit_price").eq("workshop_id", membership.workshop_id).order("name"),
    ]);
    if (orderError || stockError) { setError(getAuthErrorMessage(orderError || stockError)); return; }
    setOrders(data || []); setInventory((stock || []) as InventoryItem[]);
    if (!orderId && data?.length) setOrderId(data[0].id);
  }, [session?.user.id, orderId]);
  const loadAssets = useCallback(async () => {
    if (!orderId) { setParts([]); setPhotos([]); return; }
    const [{ data: partRows, error: partError }, { data: photoRows, error: photoError }] = await Promise.all([
      supabase.from("work_order_parts").select("id, name, part_number, quantity, unit_price, markup_percent, inventory_item_id").eq("work_order_id", orderId).order("created_at"),
      supabase.from("work_order_photos").select("id, storage_path").eq("work_order_id", orderId).order("created_at"),
    ]);
    if (partError || photoError) { setError(getAuthErrorMessage(partError || photoError)); return; }
    setParts((partRows || []) as Part[]);
    const withUrls = await Promise.all((photoRows || []).map(async (photo) => {
      const { data } = await supabase.storage.from("work-order-photos").createSignedUrl(photo.storage_path, 3600);
      return { ...photo, url: data?.signedUrl };
    }));
    setPhotos(withUrls as Photo[]);
  }, [orderId]);
  useEffect(() => { void loadOrders(); }, [loadOrders]);
  useEffect(() => { void loadAssets(); }, [loadAssets]);

  const uploadPhotos = async (files: FileList | null) => {
    if (!files || !orderId || !workshopId) return;
    setBusy(true); setError("");
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/") || file.size > 8 * 1024 * 1024) { setError("Csak képfájl tölthető fel, legfeljebb 8 MB méretben."); continue; }
      const path = `${workshopId}/${orderId}/${crypto.randomUUID()}.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`;
      const { error: uploadError } = await supabase.storage.from("work-order-photos").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) { setError(getAuthErrorMessage(uploadError)); continue; }
      const { error: metadataError } = await supabase.from("work_order_photos").insert({ work_order_id: orderId, workshop_id: workshopId, storage_path: path });
      if (metadataError) { await supabase.storage.from("work-order-photos").remove([path]); setError(getAuthErrorMessage(metadataError)); }
    }
    setBusy(false); await loadAssets();
  };
  const resetPartForm = () => { setEditingPartId(""); setInventoryItemId(""); setPartName(""); setPartNumber(""); setQuantity("1"); setUnitPrice("0"); setMarkup("0"); };
  const editPart = (part: Part) => { setEditingPartId(part.id); setInventoryItemId(part.inventory_item_id || ""); setPartName(part.name); setPartNumber(part.part_number || ""); setQuantity(String(part.quantity)); setUnitPrice(String(part.unit_price)); setMarkup(String(part.markup_percent)); };
  const chooseInventoryItem = (id: string) => {
    setInventoryItemId(id);
    const item = inventory.find((entry) => entry.id === id);
    setPartName(item?.name || ""); setPartNumber(item?.part_number || "");
    if (item) setUnitPrice(String(item.unit_price));
  };
  const savePart = async (event: React.FormEvent) => {
    event.preventDefault(); if (!orderId || !workshopId) return;
    setBusy(true); setError("");
    const values = { inventory_item_id: inventoryItemId || null, name: partName.trim(), part_number: partNumber.trim() || null, quantity: Number(quantity), unit_price: Number(unitPrice), markup_percent: Number(markup) };
    const result = editingPartId
      ? await supabase.from("work_order_parts").update(values).eq("id", editingPartId)
      : await supabase.from("work_order_parts").insert({ ...values, work_order_id: orderId, workshop_id: workshopId });
    setBusy(false);
    if (result.error) { setError(getAuthErrorMessage(result.error)); return; }
    resetPartForm(); await Promise.all([loadAssets(), loadOrders()]);
  };
  const removePart = async (id: string) => { const { error: deleteError } = await supabase.from("work_order_parts").delete().eq("id", id); if (deleteError) setError(getAuthErrorMessage(deleteError)); else await Promise.all([loadAssets(), loadOrders()]); };
  const removePhoto = async (photo: Photo) => {
    const { error: storageError } = await supabase.storage.from("work-order-photos").remove([photo.storage_path]);
    if (storageError) { setError(getAuthErrorMessage(storageError)); return; }
    const { error: rowError } = await supabase.from("work_order_photos").delete().eq("id", photo.id);
    if (rowError) setError(getAuthErrorMessage(rowError)); else await loadAssets();
  };
  const selectedOrder = orders.find((order) => order.id === orderId);
  const partsTotal = parts.reduce((sum, part) => sum + part.quantity * sellUnitPrice(part), 0);
  const profitTotal = parts.reduce((sum, part) => sum + part.quantity * (sellUnitPrice(part) - Number(part.unit_price)), 0);

  return <main className="min-h-screen bg-[#f7f7f4] px-5 py-7 text-[#202b2a] md:px-9 md:py-10"><div className="mx-auto max-w-[1050px]"><Link to="/" className="mb-6 inline-flex items-center gap-2 text-[12px] font-semibold text-[#68716e]"><ArrowLeft size={16}/> Vissza a munkalapokhoz</Link><header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.4px] text-[#0f766e]"><CarFront size={15}/>Munkalap-kezelés</div><h1 className="text-[29px] font-bold tracking-[-1px]">Fotók és alkatrészek</h1><p className="mt-1 text-[13px] text-[#7c8581]">Csatolj képeket, rögzíts alkatrészeket és állítsd be az árrést.</p></div><select value={orderId} onChange={(event) => { setOrderId(event.target.value); resetPartForm(); }} className={`${input} h-11 max-w-[420px] bg-white font-semibold`}><option value="">Válassz munkalapot</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.number} · {order.customer} · {order.asset}</option>)}</select></header>
    {error && <div role="alert" className="mt-5 rounded-xl border border-[#efcdc6] bg-[#fff4f1] px-4 py-3 text-[12px] text-[#984e43]">{error}</div>}
    {selectedOrder ? <div className="mt-7 grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
      <section className="rounded-[20px] border border-[#e9e9e3] bg-white p-5 md:p-6"><div className="flex items-center justify-between"><div><div className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">{selectedOrder.number}</div><h2 className="mt-1 text-[17px] font-bold">Munkafotók</h2></div><label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#0f766e] px-3 text-[11px] font-bold text-white hover:bg-[#0b625c]"><ImagePlus size={15}/>{busy ? "Feltöltés…" : "Fotó hozzáadása"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={(event) => { void uploadPhotos(event.target.files); event.currentTarget.value = ""; }} className="sr-only"/></label></div><p className="mt-2 text-[11px] text-[#89928f]">JPG, PNG vagy WebP formátum, fotónként legfeljebb 8 MB.</p>{photos.length ? <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">{photos.map((photo) => <div key={photo.id} className="group relative overflow-hidden rounded-xl border border-[#e8e9e4] bg-[#f5f6f2]">{photo.url ? <img src={photo.url} alt={`${selectedOrder.number} munkafotó`} className="aspect-square w-full object-cover"/> : <div className="grid aspect-square place-items-center"><Camera className="text-[#89928f]"/></div>}<button onClick={() => void removePhoto(photo)} aria-label="Fotó törlése" className="absolute right-2 top-2 rounded-lg bg-white/95 p-2 text-[#984e43] shadow"><Trash2 size={14}/></button></div>)}</div> : <div className="mt-5 rounded-xl border border-dashed border-[#d9ded8] px-4 py-10 text-center"><Camera className="mx-auto mb-2 text-[#9aa19e]" size={22}/><p className="text-[12px] font-semibold">Ehhez a munkalaphoz még nincs fotó.</p></div>}</section>
      <section className="rounded-[20px] border border-[#e9e9e3] bg-white p-5 md:p-6"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#e6f3ef] text-[#0f766e]"><PackagePlus size={18}/></div><div><div className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#0f766e]">Felhasználás és eladási ár</div><h2 className="text-[17px] font-bold">Alkatrészek</h2></div></div>
        <form onSubmit={savePart} className="mt-5 grid gap-3"><label className={labelClass}>Készleten lévő alkatrész<select value={inventoryItemId} onChange={(event) => chooseInventoryItem(event.target.value)} className={`${input} mt-1.5`}><option value="">Kézi alkatrész (készletlevonás nélkül)</option>{inventory.map((item) => <option key={item.id} value={item.id}>{item.name}{item.part_number ? ` · ${item.part_number}` : ""} · készlet: {item.quantity}</option>)}</select></label><label className={labelClass}>Alkatrész megnevezése<input required value={partName} onChange={(event) => setPartName(event.target.value)} className={`${input} mt-1.5`} placeholder="Pl. olajszűrő"/></label><label className={labelClass}>Cikkszám (nem kötelező)<input value={partNumber} onChange={(event) => setPartNumber(event.target.value)} className={`${input} mt-1.5`} placeholder="Pl. FBHAB-FKS"/></label><div className="grid grid-cols-2 gap-3"><label className={labelClass}>Beszerzési egységár (Ft)<input required type="number" min="0" step="1" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} className={`${input} mt-1.5`}/></label><label className={labelClass}>Mennyiség<input required type="number" min="0.01" step="0.01" value={quantity} onChange={(event) => setQuantity(event.target.value)} className={`${input} mt-1.5`}/></label></div><label className={labelClass}>Profit / árrés (%)<input required type="number" min="0" step="0.1" value={markup} onChange={(event) => setMarkup(event.target.value)} className={`${input} mt-1.5`}/></label><div className="rounded-xl bg-[#f1f8f5] px-3 py-2 text-[10px] font-semibold text-[#0f766e]">Eladási egységár: {(Number(unitPrice || 0) * (1 + Number(markup || 0) / 100)).toLocaleString("hu-HU")} Ft</div><div className="flex gap-2"><button disabled={busy} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0f766e] text-[11px] font-bold text-white disabled:opacity-60"><PackagePlus size={15}/>{busy ? "Mentés…" : editingPartId ? "Alkatrész mentése" : "Alkatrész rögzítése"}</button>{editingPartId && <button type="button" onClick={resetPartForm} className="flex h-10 items-center gap-1 rounded-xl border px-3 text-[11px] font-semibold text-[#68716e]"><X size={14}/>Mégse</button>}</div></form>
        <div className="mt-5 divide-y divide-[#f0f0ec]">{parts.map((part) => <div key={part.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><div className="truncate text-[12px] font-bold">{part.name}</div>{part.part_number && <div className="mt-0.5 text-[10px] font-semibold text-[#0f766e]">Cikkszám: {part.part_number}</div>}<div className="mt-1 text-[10px] text-[#89928f]">Beszerzés: {Number(part.unit_price).toLocaleString("hu-HU")} Ft · +{Number(part.markup_percent)}% · {part.quantity} db</div></div><div className="flex items-center gap-2"><span className="whitespace-nowrap text-[11px] font-bold">{(part.quantity * sellUnitPrice(part)).toLocaleString("hu-HU")} Ft</span><button onClick={() => editPart(part)} aria-label={`${part.name} szerkesztése`} className="rounded-lg p-2 text-[#0f766e] hover:bg-[#e8f3f0]"><Pencil size={14}/></button><button onClick={() => void removePart(part.id)} aria-label="Alkatrész törlése" className="rounded-lg p-2 text-[#984e43] hover:bg-[#fff4f1]"><Trash2 size={14}/></button></div></div>)}{parts.length === 0 && <p className="py-7 text-center text-[11px] text-[#89928f]">Még nincs alkatrész rögzítve.</p>}</div>
        {parts.length > 0 && <div className="mt-2 space-y-2 border-t border-[#e9e9e3] pt-3 text-[12px]"><div className="flex justify-between font-semibold text-[#68716e]"><span>Alkatrészek profitja</span><span>{profitTotal.toLocaleString("hu-HU")} Ft</span></div><div className="flex justify-between font-extrabold"><span>Alkatrészek eladási összesen</span><span className="text-[#0f766e]">{partsTotal.toLocaleString("hu-HU")} Ft</span></div></div>}
      </section><div className="lg:col-span-2"><VhcChecklist workOrderId={selectedOrder.id} workshopId={workshopId} workOrderNumber={selectedOrder.number}/></div></div> : <div className="mt-7 rounded-[20px] border border-dashed border-[#d9ded8] bg-white px-5 py-14 text-center"><CarFront className="mx-auto mb-3 text-[#9aa19e]" size={24}/><p className="text-[13px] font-bold">{orders.length ? "Válassz egy munkalapot" : "Még nincs munkalap"}</p></div>}
  </div></main>;
}
