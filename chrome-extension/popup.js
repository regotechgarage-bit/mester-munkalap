const endpoint = "https://vtwqvqbxpjrfkwxctirk.supabase.co/functions/v1/parts-extension";
const anonKey = "sb_publishable_bQOlcDpReTbEi-NRUCws7Q_PFnqxF9L";
const status = document.getElementById("status");
const pairing = document.getElementById("pairing");
const importer = document.getElementById("import");
const post = async (body) => {
  const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", apikey: anonKey }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "A kérés nem sikerült.");
  return result;
};
const showState = async () => {
  const { deviceToken } = await chrome.storage.local.get("deviceToken");
  pairing.hidden = Boolean(deviceToken);
  importer.hidden = !deviceToken;
};
const parseCSV = (text) => {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delimiter = firstLine.includes(";") ? ";" : ",";
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && text[i + 1] === '"' && quoted) { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  if (rows.length < 2) throw new Error("A CSV üres vagy hibás.");
  const headers = rows.shift().map((value) => value.trim().replace(/^\uFEFF/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""));
  const aliases = { name: ["name", "megnevezes", "termeknev", "cikknev", "aru"], partnumber: ["partnumber", "cikkszam", "gyartoiszam", "kod"], quantity: ["quantity", "mennyiseg", "db", "darab"], unitprice: ["unitprice", "nettoegysegar", "nettoar", "beszerzesiar", "egysegar"], sellprice: ["sellprice", "bruttoar", "listaegysegar", "eladasiar"] };
  const field = (row, name) => { const index = headers.findIndex((header) => aliases[name].includes(header)); return index < 0 ? "" : row[index] ?? ""; };
  const number = (value) => { const raw = String(value).trim().replace(/\s/g, "").replace(/(?:Ft|HUF|EUR)/gi, ""); const clean = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/\.(?=\d{3}(?:\D|$))/g, ""); return Number(clean); };
  const parts = rows.filter((values) => values.some((value) => value.trim())).map((values) => ({ name: field(values, "name").trim(), partNumber: field(values, "partnumber").trim(), quantity: number(field(values, "quantity")), unitPrice: number(field(values, "unitprice")), sellPrice: field(values, "sellprice").trim() ? number(field(values, "sellprice")) : null }));
  if (!headers.some((header) => aliases.name.includes(header)) || !headers.some((header) => aliases.quantity.includes(header)) || !headers.some((header) => aliases.unitprice.includes(header))) throw new Error("A CSV-ben név, mennyiség és nettó egységár oszlop szükséges.");
  return parts;
};
document.getElementById("pair").addEventListener("click", async () => {
  const code = document.getElementById("code").value.trim().toUpperCase();
  const deviceToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), (value) => value.toString(16).padStart(2, "0")).join("");
  try { await post({ action: "pair", code, deviceToken }); await chrome.storage.local.set({ deviceToken }); status.textContent = "Párosítás kész. Másold be a cél munkalap azonosítóját."; await showState(); }
  catch (error) { status.textContent = error.message; }
});
document.getElementById("send").addEventListener("click", async () => {
  const file = document.getElementById("csv").files[0]; const workOrderId = document.getElementById("order").value.trim();
  if (!file || !workOrderId) { status.textContent = "Válassz CSV-t és add meg a munkalap UUID-jét."; return; }
  try {
    status.textContent = "CSV feldolgozása…";
    const { deviceToken } = await chrome.storage.local.get("deviceToken");
    const parts = parseCSV(await file.text());
    const result = await post({ action: "import", deviceToken, workOrderId, parts });
    status.textContent = `${result.imported} alkatrész sikeresen átemelve.`;
  } catch (error) { status.textContent = error.message; }
});
document.getElementById("unpair").addEventListener("click", async () => { await chrome.storage.local.remove("deviceToken"); status.textContent = "Párosítás törölve erről az eszközről."; await showState(); });
void showState();
