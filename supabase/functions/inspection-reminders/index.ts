import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret" };
const functionName = "inspection-reminders";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const suppliedSecret = req.headers.get("x-cron-secret") || "";
  const { data: secretRecord, error: secretError } = await admin.from("internal_reminder_secrets").select("secret_hash").eq("id", true).maybeSingle();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(suppliedSecret)));
  const suppliedHash = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (secretError || !secretRecord?.secret_hash || suppliedHash !== secretRecord.secret_hash) return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const sender = Deno.env.get("RESEND_FROM_EMAIL");
  if (!resendKey || !sender) return new Response("Email provider is not configured", { status: 503, headers: corsHeaders });
  const expiry = new Date(); expiry.setUTCDate(expiry.getUTCDate() + 30);
  const remindDate = expiry.toISOString().slice(0, 10);
  const { data: vehicles, error: queryError } = await admin.from("vehicles").select("id, plate, make_model, inspection_expires_on, inspection_reminder_sent_for, customers!inner(name, company_name, email)").eq("inspection_expires_on", remindDate);
  if (queryError) { console.error(`[${functionName}] Failed to load expiring vehicles`, queryError); return new Response("Failed to load reminders", { status: 500, headers: corsHeaders }); }
  let sent = 0;
  for (const vehicle of vehicles || []) {
    if (vehicle.inspection_reminder_sent_for === remindDate) continue;
    const customer = Array.isArray(vehicle.customers) ? vehicle.customers[0] : vehicle.customers;
    if (!customer?.email) continue;
    const vehicleName = [vehicle.make_model, vehicle.plate].filter(Boolean).join(" · ") || "jármű";
    const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: sender, to: [customer.email], subject: "Hamarosan lejár a gépjármű műszaki vizsgája", text: `Kedves ${customer.name}!\n\nSzeretnénk emlékeztetni, hogy a(z) ${vehicleName} műszaki vizsgája 30 nap múlva, ${remindDate} napján lejár. Kérjük, egyeztessen időpontot a szervizzel.\n\nÜdvözlettel: ${customer.company_name || "Szerviz"}` }) });
    if (!response.ok) { console.error(`[${functionName}] Resend request failed`, { vehicleId: vehicle.id, status: response.status }); continue; }
    const { error: updateError } = await admin.from("vehicles").update({ inspection_reminder_sent_for: remindDate }).eq("id", vehicle.id);
    if (updateError) console.error(`[${functionName}] Failed to record sent reminder`, { vehicleId: vehicle.id, error: updateError });
    else sent += 1;
  }
  console.info(`[${functionName}] Reminder run completed`, { date: remindDate, sent });
  return new Response(JSON.stringify({ sent, reminderDate: remindDate }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
