import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const functionName = "parts-extension";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))), (byte) => byte.toString(16).padStart(2, "0")).join("");
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json();
    if (body.action === "pair") {
      if (typeof body.code !== "string" || typeof body.deviceToken !== "string" || body.deviceToken.length < 40) return json({ error: "Érvénytelen párosítási adatok." }, 400);
      const codeHash = await hash(body.code.trim().toUpperCase());
      const { data: pairing, error } = await admin.from("parts_extension_pairings").select("id").eq("code_hash", codeHash).is("token_hash", null).is("paired_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
      if (error || !pairing) return json({ error: "A kód érvénytelen, lejárt vagy már felhasznált." }, 401);
      const { data: updated, error: updateError } = await admin.from("parts_extension_pairings").update({ token_hash: await hash(body.deviceToken), paired_at: new Date().toISOString() }).eq("id", pairing.id).is("token_hash", null).select("id").maybeSingle();
      if (updateError || !updated) return json({ error: "A párosítási kódot már felhasználták." }, 409);
      return json({ paired: true });
    }
    if (body.action !== "import" || typeof body.deviceToken !== "string") return json({ error: "Ismeretlen művelet." }, 400);
    const { data: pairing, error: pairingError } = await admin.from("parts_extension_pairings").select("id, workshop_id").eq("token_hash", await hash(body.deviceToken)).not("paired_at", "is", null).maybeSingle();
    if (pairingError || !pairing) return json({ error: "A bővítmény nincs párosítva." }, 401);
    if (typeof body.workOrderId !== "string" || !Array.isArray(body.parts) || body.parts.length < 1 || body.parts.length > 100) return json({ error: "Érvénytelen munkalap vagy alkatrészlista." }, 400);
    const { data: order, error: orderError } = await admin.from("work_orders").select("id").eq("id", body.workOrderId).eq("workshop_id", pairing.workshop_id).maybeSingle();
    if (orderError || !order) return json({ error: "A munkalap nem található a párosított műhelyben." }, 404);
    const rows = body.parts.map((part: Record<string, unknown>) => {
      const name = typeof part.name === "string" ? part.name.trim().slice(0, 200) : "";
      const quantity = Number(part.quantity); const unitPrice = Number(part.unitPrice); const sellPrice = part.sellPrice == null ? null : Number(part.sellPrice);
      if (!name || !Number.isFinite(quantity) || quantity <= 0 || quantity > 10000 || !Number.isFinite(unitPrice) || unitPrice < 0 || (sellPrice !== null && (!Number.isFinite(sellPrice) || sellPrice < 0))) throw new Error("Érvénytelen alkatrészadat.");
      const markup = sellPrice === null || unitPrice === 0 ? 0 : Math.max(0, Math.min(100000, (sellPrice / unitPrice - 1) * 100));
      return { workshop_id: pairing.workshop_id, work_order_id: body.workOrderId, name, part_number: typeof part.partNumber === "string" ? part.partNumber.trim().slice(0, 100) || null : null, quantity, unit_price: unitPrice, markup_percent: markup };
    });
    const { error: insertError } = await admin.from("work_order_parts").insert(rows);
    if (insertError) { console.error(`[${functionName}] Part import failed`, { error: insertError.message }); return json({ error: "Az alkatrészek mentése nem sikerült." }, 500); }
    await admin.from("parts_extension_pairings").update({ last_used_at: new Date().toISOString() }).eq("id", pairing.id);
    console.info(`[${functionName}] Imported parts`, { count: rows.length, workOrderId: body.workOrderId });
    return json({ imported: rows.length });
  } catch (error) {
    console.error(`[${functionName}] Request failed`, { error: error instanceof Error ? error.message : String(error) });
    return json({ error: error instanceof Error ? error.message : "A kérés nem sikerült." }, 400);
  }
});
