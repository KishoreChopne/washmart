/* ---------- Shop settings: edit these before launch ---------- */
const SHOP = {
  name: "Washwell",
  // Phone / WhatsApp numbers. The first one receives list and quote messages from the website.
  phones: [
    {number: "918369630741", display: "+91 83696 30741"},   // country code 91 + 10 digits, no + or spaces
    {number: "918591630741", display: "+91 85916 30741"}
  ],
  gstin: "",                      // add your GSTIN here to show it in the footer, e.g. "27ABCDE1234F1Z5"
  legalName: "",                  // registered business name, shown in the footer when set
  email: "",                      // contact email, shown in the footer and privacy policy when set
  gstRate: 18,                    // percent, added to items marked "excl" in prices.csv
  // Pin codes where pickup and delivery run (placeholder list, confirm with the shop)
  localPins: ["400088","400043","400071","400074","400075","400089","400022","400077","400042"]
};

/* ---------- Catalogue: loaded from prices.csv ----------
   Columns: category, sku, item, unit, mrp, offer, gst (incl | excl)   [site shows mrp as the price, plus GST for "excl" rows; offer is not shown], turnaround, active (Y | N)
   Edit prices.csv in Excel or Google Sheets, or use admin.html for bulk changes. */
const CAT_META = {            // optional icon and short note per category name
  "Wash & fold":{icon:"drop",note:"by weight"},
  "Dry clean - Men":{icon:"hanger",note:"per piece"},
  "Steam Ironing":{icon:"iron",note:"press only"},
  "Sofa & chair cleaning":{icon:"home",note:"by seat size"},
  "Shoes cleaning":{icon:"shoe",note:"per pair"},
  "Dry clean - Women":{icon:"hanger",note:"per piece"},
  "Household":{icon:"home",note:"bedding, curtains, covers"},
  "Steam press":{icon:"iron",note:"press only"},
  "Shoes & bags":{icon:"shoe",note:"cleaning and care"},
  "Specialty & bridal":{icon:"star",note:"quoted after inspection"},
  "Express":{icon:"bolt",note:"faster turnaround"}
};
let CATS = [], ITEMS = [];
function parseCSV(text) {
  const rows = []; let row = [], f = "", q = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i+1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i+1] === "\n") i++; row.push(f); f = ""; if (row.some(x => x.trim())) rows.push(row); row = []; }
    else f += c;
  }
  row.push(f); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}
function buildCatalogue(text) {
  const rows = parseCSV(text), head = rows.shift().map(h => h.trim().toLowerCase());
  const ix = n => head.indexOf(n);
  const get = (r, n) => (r[ix(n)] || "").trim();
  const seen = new Map(); ITEMS = [];
  rows.forEach(r => {
    const mrp = parseFloat(get(r, "mrp"));
    if (!get(r, "item")) return;
    if (/^n/i.test(get(r, "active"))) return;
    const cname = get(r, "category") || "Other";
    if (!seen.has(cname)) { const m = CAT_META[cname] || {}; seen.set(cname, {id:"c" + seen.size, name:cname, icon:m.icon || "star", note:m.note || ""}); }
    ITEMS.push({cat:seen.get(cname).id, sku:get(r, "sku"), name:get(r, "item"), unit:get(r, "unit"),
      price:isNaN(mrp) ? null : (/^e/i.test(get(r, "gst")) ? withGst(mrp) : mrp), tat:get(r, "turnaround")});
  });
  CATS = [...seen.values()];
  Object.keys(catById).forEach(k => delete catById[k]);
  CATS.forEach(c => catById[c.id] = c);
}
async function loadPrices() {
  $("list").innerHTML = '<div class="empty"><p>Loading prices…</p></div>';
  try {
    const res = await fetch("prices.csv", {cache:"no-cache"});
    if (!res.ok) throw new Error(res.status);
    buildCatalogue(await res.text());
    pruneCart(); render(); renderCartBar();
  } catch (e) {
    $("list").innerHTML = '<div class="empty"><p><b>Could not load the price list.</b><br>Check your connection and try again, or message us on WhatsApp.</p><button class="btn line" type="button" id="retry">Try again</button></div>';
    $("count").textContent = "";
    $("retry").onclick = loadPrices;
  }
}

/* ---------- Helpers ---------- */
const $ = id => document.getElementById(id);
const inr = n => "₹" + Number(n).toLocaleString("en-IN");
const withGst = n => Math.round(n * (1 + SHOP.gstRate / 100));
const catById = {};
const svg = id => '<svg class="ico" aria-hidden="true"><use href="#i-' + id + '"/></svg>';
SHOP.waNumber = SHOP.phones[0].number;
SHOP.phoneDisplay = SHOP.phones.map(p => p.display).join(" or ");
const waLink = msg => "https://wa.me/" + SHOP.waNumber + "?text=" + encodeURIComponent(msg);
const validPin = p => /^[1-9]\d{5}$/.test(p);

const state = {q:"", cat:"all", sort:"cat", pin:""};
let cart = {};   // key -> quantity. key is the SKU, or SKU#LxB (feet) for items sold per sq ft
const skuOf = k => k.split("#")[0];
const dimsOf = k => { const p = k.split("#")[1]; if (!p) return null; const [l, b] = p.split("x").map(Number); return {l, b, area: l * b}; };
const isArea = it => /sq\s*ft/i.test(it.unit);
const num2 = n => String(+n.toFixed(2));
const unitPrice = (it, k) => it.price == null ? null : (dimsOf(k) ? Math.round(it.price * dimsOf(k).area) : it.price);
const inList = sku => Object.keys(cart).filter(k => skuOf(k) === sku).reduce((n, k) => n + cart[k], 0);

function pinLine() { return validPin(state.pin) ? "\nMy pin code: " + state.pin : ""; }
function actHtml(it) {
  if (isArea(it)) {
    const n = inList(it.sku);
    return '<button type="button" class="btn add" data-size="' + it.sku + '" aria-label="Enter size for ' + it.name.replace(/"/g, "") + '">' + (n ? "Add another size" : "Enter size") + '</button>' +
      (n ? '<span class="inlist">' + n + ' in your list</span>' : '');
  }
  const q = cart[it.sku] || 0;
  if (!q) return '<button type="button" class="btn add" data-add="' + it.sku + '" aria-label="Add ' + it.name.replace(/"/g, "") + ' to your list">' + (it.price == null ? "Add (quote)" : "Add") + '</button>';
  return stepHtml(it.sku, q, it.name);
}
function stepHtml(sku, q, name) {
  const n = name.replace(/"/g, "");
  return '<div class="step"><button type="button" data-dec="' + sku + '" aria-label="Remove one ' + n + '">−</button><output aria-label="Quantity of ' + n + '">' + q + '</output><button type="button" data-inc="' + sku + '" aria-label="Add one more ' + n + '">+</button></div>';
}
function itemMessage(it) {
  return "Hello " + SHOP.name + ", I would like a quote for:\n" +
    "• " + it.name + " (" + catById[it.cat].name + ")\n" +
    "• SKU: " + it.sku + "\n• Unit: " + it.unit + "\n" +
    "• Price: " + (it.price == null ? "please quote" : inr(it.price) + " (final price, GST included)") + pinLine() +
    "\nPlease confirm pickup or delivery and timing.";
}
function generalMessage() {
  return "Hello " + SHOP.name + ", I would like a quote." + pinLine();
}

/* ---------- Render ---------- */
function matches(it, ignoreCat) {
  if (!ignoreCat && state.cat !== "all" && it.cat !== state.cat) return false;
  const q = state.q.trim().toLowerCase();
  if (q) {
    const hay = (it.name + " " + it.sku + " " + it.unit + " " + catById[it.cat].name).toLowerCase();
    return q.split(/\s+/).every(w => hay.includes(w));
  }
  return true;
}
function rowHtml(it) {
  return '<div class="it" role="row" data-sku="' + it.sku + '">' +
    '<div class="c-item" role="cell"><span class="nm">' + it.name + '</span><span class="sku">' + it.sku + (it.tat ? ' · ' + it.tat : '') + '</span></div>' +
    '<div class="c-unit" role="cell" data-l="Unit">' + it.unit + '</div>' +
    '<div class="c-mrp" role="cell" data-l="Price">' + (it.price == null ? '<b class="rq">On request</b>' : '<b>' + inr(it.price) + '</b>') + '</div>' +
    '<div class="c-act" role="cell">' + actHtml(it) + '</div>' +
  '</div>';
}
function tableHtml(rows) {
  return '<div class="rate" role="table">' +
    '<div role="rowgroup"><div class="hd" role="row">' +
      '<div role="columnheader">Item / SKU</div><div role="columnheader">Unit</div><div role="columnheader">Price</div>' +
      '<div role="columnheader">Add</div>' +
    '</div></div><div role="rowgroup">' + rows.map(rowHtml).join("") + '</div></div>';
}
function sorted(rows) {
  const r = rows.slice();
  if (state.sort === "low") r.sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9));
  else if (state.sort === "high") r.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  else if (state.sort === "az") r.sort((a, b) => a.name.localeCompare(b.name));
  return r;
}
function render() {
  const rows = ITEMS.filter(it => matches(it));
  let html = "";
  if (!rows.length) {
    html = '<div class="empty"><p><b>No items match.</b><br>Try a different word or clear the filters.</p>' +
      '<button class="btn line" type="button" id="empty-reset">Clear filters</button></div>';
  } else if (state.sort === "cat") {
    CATS.forEach(c => {
      const g = rows.filter(it => it.cat === c.id);
      if (g.length) html += '<section class="group" aria-label="' + c.name + '"><h2>' + svg(c.icon) + c.name + ' <small>' + c.note + '</small></h2>' + tableHtml(g) + '</section>';
    });
  } else {
    html = '<section class="group" aria-label="All items">' + tableHtml(sorted(rows)) + '</section>';
  }
  $("list").innerHTML = html;
  $("count").textContent = rows.length + (rows.length === 1 ? " item" : " items");
  const er = $("empty-reset"); if (er) er.onclick = resetAll;
  renderChips();
}
function renderChips() {
  const all = ITEMS.filter(it => matches(it, true)).length;
  const mk = (id, name, icon, n) => '<button type="button" class="chip" data-cat="' + id + '" aria-pressed="' + (state.cat === id) + '">' +
    svg(icon) + name + ' <span class="n">' + n + '</span></button>';
  $("chips").innerHTML = mk("all", "All", "all", all) +
    CATS.map(c => mk(c.id, c.name, c.icon, ITEMS.filter(it => it.cat === c.id && matches(it, true)).length)).join("");
}
function resetAll() {
  state.q = ""; state.cat = "all"; state.sort = "cat";
  $("q").value = ""; $("f-sort").value = "cat";
  render();
}

/* ---------- Contact links ---------- */
function fillBusiness() {
  const li = t => { const e = document.createElement("li"); e.textContent = t; return e; };
  const box = $("biz-extra");
  if (SHOP.legalName) box.append(li("Legal name: " + SHOP.legalName));
  if (SHOP.gstin) box.append(li("GSTIN: " + SHOP.gstin));
  if (SHOP.email) { box.append(li("Email: " + SHOP.email)); $("p-email").textContent = " or by emailing " + SHOP.email; }
  $("copy").textContent = "© " + new Date().getFullYear() + " " + (SHOP.legalName || SHOP.name) + ".";
}
function wireContacts() {
  fillBusiness();
  document.querySelectorAll("[data-call]").forEach(a => a.href = "tel:+" + SHOP.waNumber);
  document.querySelectorAll("[data-phone-text]").forEach(s => s.textContent = SHOP.phoneDisplay);
  document.querySelectorAll("[data-wa],[data-wa-general]").forEach(a => { a.target = "_blank"; a.rel = "noopener"; });
  // Footer: every number, each a tap-to-call link
  const pl = $("phone-list");
  SHOP.phones.forEach(p => { const li = document.createElement("li"), l = document.createElement("a"); l.href = "tel:+" + p.number; l.textContent = p.display; li.append(l); pl.append(li); });
  // The Call buttons open a small chooser that lists every number with Call and WhatsApp links
  const list = $("cd-list");
  SHOP.phones.forEach(p => {
    const li = document.createElement("li"), n = document.createElement("b"), box = document.createElement("span");
    n.textContent = p.display;
    const call = document.createElement("a"); call.className = "btn call2"; call.href = "tel:+" + p.number; call.textContent = "Call";
    const wa = document.createElement("a"); wa.className = "btn wa"; wa.href = "https://wa.me/" + p.number; wa.target = "_blank"; wa.rel = "noopener"; wa.textContent = "WhatsApp";
    box.append(call, wa); li.append(n, box); list.append(li);
  });
  document.querySelectorAll("[data-call]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); $("calldlg").showModal(); }));
  $("cd-close").addEventListener("click", () => $("calldlg").close());
  $("calldlg").addEventListener("click", e => { if (e.target === $("calldlg")) $("calldlg").close(); });
  updateGeneralLinks();
}
function updateGeneralLinks() {
  document.querySelectorAll("[data-wa],[data-wa-general]").forEach(a => a.href = waLink(generalMessage()));
}

/* ---------- Pin code check ---------- */
function pinInfo(p) {
  if (!p) return null;
  if (!validPin(p)) return {c:"no", t:"Enter a valid 6-digit pin code.", d:"Indian pin codes have 6 digits and do not start with 0."};
  if (SHOP.localPins.includes(p)) return {c:"ok", t:"Pickup and delivery available at " + p + ".", d:"Message us on WhatsApp to fix a slot. You can also walk in."};
  if (/^(400|401|4106|4210|4212|4213|4214)/.test(p)) return {c:"mid", t:"Mumbai region: pickup on request.", d:"We may be able to collect from " + p + ". Charges and timing are confirmed on WhatsApp. Walk-in is always open."};
  return {c:"no", t:"No regular pickup in " + p + ".", d:"We mainly serve Deonar and nearby areas of Mumbai. Ask us on WhatsApp if you want to courier garments."};
}
function showPin() {
  const r = $("pin-result"), info = pinInfo(state.pin);
  if (!info) { r.className = "result"; r.innerHTML = ""; return; }
  r.className = "result show " + info.c;
  r.innerHTML = info.t + "<span>" + info.d + "</span>";
}
function setPin(v, from) {
  state.pin = v.replace(/\D/g, "").slice(0, 6);
  if (from !== "pin") $("pin").value = state.pin;
  if (from !== "q-pin") $("q-pin").value = state.pin;
  if (from !== "c-pin") $("c-pin").value = state.pin;
  showPin(); updateGeneralLinks(); updateEnquiry(); render();
}

/* ---------- Enquiry form ---------- */
function formData() {
  return {
    name: $("q-name").value.trim(),
    phone: $("q-phone").value.replace(/[\s-]/g, "").replace(/^(\+?91|0)/, ""),
    pin: $("q-pin").value.trim(),
    service: $("q-service").value,
    mode: $("q-mode").value,
    notes: $("q-notes").value.trim()
  };
}
function enquiryMessage(d) {
  return "Hello " + SHOP.name + ", I would like a quote.\n" +
    "Name: " + (d.name || "-") + "\nMobile: " + (d.phone || "-") + "\nPin code: " + (d.pin || "-") + "\n" +
    "Service: " + d.service + "\nMode: " + d.mode + "\nItems: " + (d.notes || "-");
}
function updateEnquiry() { $("enq-wa").href = waLink(enquiryMessage(formData())); }
function validate() {
  const d = formData();
  const checks = [["w-name", d.name.length > 1], ["w-phone", /^[6-9]\d{9}$/.test(d.phone)], ["w-pin", validPin(d.pin)]];
  let ok = true;
  checks.forEach(([id, good]) => { $(id).classList.toggle("bad", !good); if (!good) ok = false; });
  return ok;
}

/* ---------- Policies open from links ---------- */
function openPolicy() {
  const id = location.hash.slice(1);
  const el = id && document.getElementById(id);
  if (el && el.matches("details.pol")) { el.open = true; el.scrollIntoView({block:"start"}); }
}

/* ---------- Events ---------- */
$("q").addEventListener("input", e => { state.q = e.target.value; render(); });
$("f-sort").addEventListener("change", e => { state.sort = e.target.value; render(); });
$("reset").addEventListener("click", resetAll);
$("chips").addEventListener("click", e => {
  const b = e.target.closest("[data-cat]"); if (!b) return;
  state.cat = b.dataset.cat; render();
  const active = $("chips").querySelector('[aria-pressed="true"]'); if (active) active.scrollIntoView({inline:"nearest", block:"nearest"});
});
$("pin").addEventListener("input", e => setPin(e.target.value, "pin"));
$("q-pin").addEventListener("input", e => setPin(e.target.value, "q-pin"));
["q-name","q-phone","q-service","q-mode","q-notes"].forEach(id => {
  $(id).addEventListener("input", updateEnquiry); $(id).addEventListener("change", updateEnquiry);
});
$("enq").addEventListener("submit", e => e.preventDefault());
$("enq-wa").addEventListener("click", e => {
  updateEnquiry();
  if (!validate()) { e.preventDefault(); const bad = document.querySelector(".field.bad input"); if (bad) bad.focus(); }
  else { $("enq-wa").target = "_blank"; $("enq-wa").rel = "noopener"; }
});
document.querySelectorAll("[data-open]").forEach(a => a.addEventListener("click", () => setTimeout(openPolicy, 0)));
addEventListener("hashchange", openPolicy);

/* ---------- Cart (a list with an estimated total, sent on WhatsApp) ---------- */
const bySku = sku => ITEMS.find(i => i.sku === sku);
function saveCart() { try { localStorage.setItem("wm_cart", JSON.stringify(cart)); } catch (e) {} }
function loadCart() { try { cart = JSON.parse(localStorage.getItem("wm_cart") || "{}") || {}; } catch (e) { cart = {}; } }
function pruneCart() { Object.keys(cart).forEach(k => { if (!bySku(skuOf(k)) || !(cart[k] > 0)) delete cart[k]; }); saveCart(); }
function cartTotals() {
  let total = 0, count = 0, quote = 0;
  Object.entries(cart).forEach(([key, q]) => { const it = bySku(skuOf(key)); if (!it) return; count += q; if (it.price == null) quote++; else total += unitPrice(it, key) * q; });
  return {total, count, quote};
}
function setQty(sku, q) {
  if (q > 99) q = 99;
  if (q <= 0) delete cart[sku]; else cart[sku] = q;
  saveCart();
  const it = bySku(skuOf(sku)), row = document.querySelector('.it[data-sku="' + skuOf(sku) + '"] .c-act');
  if (row && it) {
    const had = document.activeElement && document.activeElement.closest && document.activeElement.closest(".c-act") === row;
    row.innerHTML = actHtml(it);
    if (had) { const b = row.querySelector("[data-inc],[data-add]"); if (b) b.focus(); }
  }
  renderCartBar(); if ($("cart").open) renderCart();
}
function renderCartBar() {
  const t = cartTotals(), bar = $("cartbar");
  bar.classList.toggle("show", t.count > 0);
  document.body.classList.toggle("has-cart", t.count > 0);
  $("cb-total").textContent = inr(t.total) + (t.quote ? " + quote" : "");
  $("cb-count").textContent = t.count + (t.count === 1 ? " item" : " items") + " in your list";
}
function renderCart() {
  const keys = Object.keys(cart).filter(k => bySku(skuOf(k)));
  if (!keys.length) { $("cart").close(); return; }
  $("cart-lines").innerHTML = keys.map(k => {
    const it = bySku(skuOf(k)), q = cart[k], d = dimsOf(k), up = unitPrice(it, k);
    const label = it.name + (d ? ' (' + num2(d.l) + ' × ' + num2(d.b) + ' ft)' : '');
    const sub = d ? num2(d.area) + ' sq ft at ' + inr(it.price) + ' per sq ft · ' + inr(up) + ' each' : it.unit + ' · ' + (up == null ? 'price on request' : inr(up) + ' each');
    return '<div class="cartline"><div><div class="ln">' + label + '</div><div class="lu">' + sub + '</div></div>' +
      '<div class="lt">' + (up == null ? 'Quote' : inr(up * q)) + '</div>' + stepHtml(k, q, label) +
      '<button type="button" class="rm" data-rm="' + k + '" aria-label="Remove ' + label.replace(/"/g, "") + ' from the list">Remove</button></div>';
  }).join("");
  const t = cartTotals();
  $("ct-total").textContent = inr(t.total) + (t.quote ? " + quote" : "");
  $("ct-note").textContent = "GST included." + (t.quote ? " " + t.quote + (t.quote === 1 ? " item is" : " items are") + " priced after we see them." : "") + " Final bill after inspection.";
  cartLink();
}
function custData() {
  return {mode:$("c-mode").value, name:$("c-name").value.trim(), phone:$("c-phone").value.replace(/[\s-]/g, "").replace(/^(\+?91|0)/, ""),
    addr:$("c-addr").value.trim(), pin:$("c-pin").value.trim(), date:$("c-date").value, slot:$("c-slot").value, notes:$("c-notes").value.trim()};
}
function isMonday(v) { return v && new Date(v + "T00:00:00").getDay() === 1; }
function cartMessage() {
  const d = custData(), t = cartTotals(); let n = 0;
  const lines = Object.keys(cart).filter(k => bySku(skuOf(k))).map(k => {
    const it = bySku(skuOf(k)), q = cart[k], d = dimsOf(k), up = unitPrice(it, k);
    const size = d ? " size " + num2(d.l) + " x " + num2(d.b) + " ft (" + num2(d.area) + " sq ft)" : "";
    return ++n + ". " + it.name + " (" + it.sku + ")" + size + " x" + q + (d ? "" : " " + it.unit) + " - " + (up == null ? "price to be quoted" : inr(up) + " each = " + inr(up * q));
  });
  const when = d.date ? new Date(d.date + "T00:00:00").toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"}) + ", " + d.slot : "any day, " + d.slot;
  return "Hello " + SHOP.name + ", I would like to book a " + (d.mode === "pickup" ? "pickup" : "drop-off") + ".\n\nMY LIST\n" + lines.join("\n") +
    "\n\nEstimated total (GST included): " + inr(t.total) + (t.quote ? " + " + t.quote + " item(s) to be quoted" : "") +
    "\n\nName: " + (d.name || "-") + "\nMobile: " + (d.phone || "-") +
    (d.mode === "pickup" ? "\nAddress: " + (d.addr || "-") + "\nPin code: " + (d.pin || "-") : "\nI will drop the clothes at the shop") +
    "\nPreferred " + (d.mode === "pickup" ? "pickup" : "drop-off") + ": " + when + (d.notes ? "\nNotes: " + d.notes : "") +
    "\n\nPlease confirm the time and final charges.  \nKindly note that the above is only an estimate and the final bill will be calculated after inspection of the clothes / shoes / household items.";
}
function cartLink() {
  $("c-addrbox").style.display = $("c-mode").value === "pickup" ? "grid" : "none";
  $("c-send").href = waLink(cartMessage());
  try { const d = custData(); localStorage.setItem("wm_cust", JSON.stringify({name:d.name, phone:$("c-phone").value, addr:d.addr, pin:d.pin})); } catch (e) {}
}
function cartValid() {
  const d = custData(), pk = d.mode === "pickup";
  const checks = [["cw-name", d.name.length > 1], ["cw-phone", /^[6-9]\d{9}$/.test(d.phone)], ["cw-addr", !pk || d.addr.length > 4], ["cw-pin", !pk || validPin(d.pin)], ["cw-date", !isMonday(d.date)]];
  let first = null;
  checks.forEach(([id, ok]) => { $(id).classList.toggle("bad", !ok); if (!ok && !first) first = id; });
  if (first) { const el = $(first).querySelector("input,textarea"); if (el) el.focus(); }
  return !first;
}
function initCart() {
  loadCart();
  try { const c = JSON.parse(localStorage.getItem("wm_cust") || "{}"); $("c-name").value = c.name || ""; $("c-phone").value = c.phone || ""; $("c-addr").value = c.addr || ""; if (c.pin) setPin(c.pin, "c-pin"); } catch (e) {}
  const today = new Date(), iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $("c-date").min = iso;
  $("list").addEventListener("click", e => {
    const b = e.target.closest("[data-add],[data-inc],[data-dec],[data-size]"); if (!b) return;
    if (b.dataset.size) { openSize(b.dataset.size); return; }
    const sku = b.dataset.add || b.dataset.inc || b.dataset.dec;
    setQty(sku, (cart[sku] || 0) + (b.dataset.dec ? -1 : 1));
  });
  $("cart").addEventListener("click", e => {
    if (e.target === $("cart")) { $("cart").close(); return; }
    const b = e.target.closest("[data-inc],[data-dec],[data-rm]"); if (!b) return;
    const sku = b.dataset.inc || b.dataset.dec || b.dataset.rm;
    setQty(sku, b.dataset.rm ? 0 : (cart[sku] || 0) + (b.dataset.dec ? -1 : 1));
  });
  $("cb-open").addEventListener("click", () => { renderCart(); if (Object.keys(cart).length) $("cart").showModal(); });
  $("cart-close").addEventListener("click", () => $("cart").close());
  $("c-clear").addEventListener("click", () => { Object.keys(cart).forEach(k => delete cart[k]); saveCart(); $("cart").close(); render(); renderCartBar(); });
  ["c-mode","c-name","c-phone","c-addr","c-date","c-slot","c-notes"].forEach(id => { $(id).addEventListener("input", cartLink); $(id).addEventListener("change", cartLink); });
  $("c-pin").addEventListener("input", e => { setPin(e.target.value, "c-pin"); cartLink(); });
  $("c-send").addEventListener("click", e => { cartLink(); if (!cartValid()) e.preventDefault(); });
  $("cart").addEventListener("input", e => { const f = e.target.closest(".field"); if (f) f.classList.remove("bad"); });
}

/* ---------- Size calculator for items priced per sq ft (curtains, carpets) ---------- */
const UNIT_FT = {ft:1, in:1/12, cm:1/30.48};
const UNIT_LABEL = {ft:"ft", in:"in", cm:"cm"};
let sizeSku = null, sizeCalcResult = null;
function openSize(sku) {
  const it = bySku(sku); if (!it) return;
  sizeSku = sku;
  $("sz-h").textContent = it.name;
  $("sz-rate").textContent = inr(it.price) + " per sq ft, GST included";
  $("sz-l").value = ""; $("sz-b").value = ""; $("sz-q").value = "1";
  sizeCalc(); $("sizedlg").showModal(); $("sz-l").focus();
}
function sizeCalc() {
  const it = bySku(sizeSku), u = $("sz-u").value, f = UNIT_FT[u];
  const l = parseFloat($("sz-l").value), b = parseFloat($("sz-b").value), q = parseInt($("sz-q").value, 10);
  const lf = +(l * f).toFixed(2), bf = +(b * f).toFixed(2);
  const ok = it && l > 0 && b > 0 && lf > 0 && bf > 0 && lf <= 200 && bf <= 200 && q >= 1 && q <= 99;
  sizeCalcResult = null;
  if (!ok) {
    $("sz-area").textContent = (l > 0 || b > 0) ? "Enter a length and breadth above zero." : "Enter length and breadth.";
    $("sz-total").textContent = "₹0"; $("sz-add").disabled = true; return;
  }
  const area = lf * bf, per = Math.round(it.price * area), total = per * q;
  sizeCalcResult = {lf, bf, q};
  $("sz-area").textContent = num2(l) + " × " + num2(b) + " " + UNIT_LABEL[u] + " = " + num2(area) + " sq ft. " + inr(per) + " each" + (q > 1 ? ", " + q + " pieces" : "") + ".";
  $("sz-total").textContent = inr(total); $("sz-add").disabled = false;
}
function addSize() {
  if (!sizeCalcResult) return;
  const key = sizeSku + "#" + num2(sizeCalcResult.lf) + "x" + num2(sizeCalcResult.bf);
  setQty(key, Math.min(99, (cart[key] || 0) + sizeCalcResult.q));
  $("sizedlg").close();
}
function initSize() {
  ["sz-l","sz-b","sz-q","sz-u"].forEach(id => { $(id).addEventListener("input", sizeCalc); $(id).addEventListener("change", sizeCalc); });
  $("sz-add").addEventListener("click", addSize);
  $("sz-cancel").addEventListener("click", () => $("sizedlg").close());
  $("sizedlg").addEventListener("click", e => { if (e.target === $("sizedlg")) $("sizedlg").close(); });
  $("sizeform").addEventListener("submit", e => { e.preventDefault(); addSize(); });
}

/* ---------- Back to top ---------- */
function initToTop() {
  const b = $("totop");
  const sync = () => { b.hidden = window.scrollY < 500; };
  addEventListener("scroll", sync, {passive:true}); sync();
  b.addEventListener("click", () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({top:0, behavior: calm ? "auto" : "smooth"});
    document.querySelector(".brand").focus({preventScroll:true});
  });
}

/* ---------- Start ---------- */
initCart();
initSize();
initToTop();
wireContacts();
loadPrices();
openPolicy();
