const COLS = ["category","sku","item","unit","mrp","offer","gst","turnaround","active"];
let data = [], orig = [];
const $ = id => document.getElementById(id);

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
const esc = v => /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
function toCSV() { return [COLS.join(",")].concat(data.map(r => COLS.map(c => esc(String(r[c] ?? ""))).join(","))).join("\r\n") + "\r\n"; }

function load(text, label) {
  const rows = parseCSV(text), head = rows.shift().map(h => h.trim().toLowerCase());
  if (COLS.some(c => !head.includes(c))) { $("status").textContent = "This file is missing columns. Expected: " + COLS.join(", "); return; }
  data = rows.map(r => Object.fromEntries(COLS.map(c => [c, (r[head.indexOf(c)] || "").trim()])));
  data.forEach(r => { if (!r.active) r.active = "Y"; });
  orig = JSON.parse(JSON.stringify(data));
  $("status").textContent = "Loaded " + data.length + " items from " + label + ".";
  $("bulk").hidden = false; $("editor").hidden = false;
  const cats = [...new Set(data.map(r => r.category))];
  $("b-scope").innerHTML = '<option value="*">All categories</option>' + cats.map(c => '<option>' + c.replace(/&/g, "&amp;") + '</option>').join("");
  draw();
}

function draw() {
  const f = $("e-filter").value.trim().toLowerCase();
  const body = $("rows"); body.innerHTML = "";
  data.forEach((r, i) => {
    if (f && !(r.item + " " + r.sku).toLowerCase().includes(f)) return;
    const o = orig[i] || {}, tr = document.createElement("tr");
    if (/^n/i.test(r.active)) tr.className = "off";
    const text = k => { const td = document.createElement("td"); td.textContent = r[k]; return td; };
    tr.append(text("category"), text("sku"), text("item"), text("unit"));
    const num = k => {
      const td = document.createElement("td"); td.className = "num" + (r[k] !== o[k] ? " chg" : "");
      const inp = document.createElement("input"); inp.type = "number"; inp.step = "any"; inp.min = "0"; inp.inputMode = "decimal"; inp.value = r[k];
      inp.setAttribute("aria-label", k + " for " + r.item);
      inp.onchange = () => { r[k] = inp.value; r.offer = inp.value; draw(); };
      td.append(inp);
      if (r.mrp === "") { const w = document.createElement("div"); w.className = "warn"; w.textContent = "On request"; td.append(w); }
      return td;
    };
    tr.append(num("mrp"));
    const a = document.createElement("td"); a.className = r.active !== o.active ? "chg" : "";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !/^n/i.test(r.active); cb.style.cssText = "width:24px;min-height:24px";
    cb.setAttribute("aria-label", "Show " + r.item);
    cb.onchange = () => { r.active = cb.checked ? "Y" : "N"; draw(); }; a.append(cb); tr.append(a);
    body.append(tr);
  });
}

function roundTo(n, step) { return step > 0 ? Math.round(n / step) * step : Math.round(n * 100) / 100; }
function apply() {
  const scope = $("b-scope").value, act = $("b-action").value, v = parseFloat($("b-val").value), step = parseFloat($("b-round").value);
  if (isNaN(v)) { $("status").textContent = "Enter a number in Value."; return; }
  let n = 0;
  data.forEach(r => {
    if (scope !== "*" && r.category !== scope) return;
    if (r.mrp === "") return;
    let mrp = +r.mrp;
    if (act === "pct") mrp *= 1 + v / 100; else mrp += v;
    r.mrp = String(Math.max(0, roundTo(mrp, step))); r.offer = r.mrp; n++;
  });
  $("status").textContent = "Changed " + n + " rows. Review the yellow cells, then download.";
  draw();
}
function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([toCSV()], {type:"text/csv;charset=utf-8"}));
  a.download = "prices.csv"; document.body.append(a); a.click(); a.remove();
  $("status").textContent = "Downloaded prices.csv. Upload it to your site to go live.";
}

$("file").onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => load(t, f.name)); };
$("fetch").onclick = () => fetch("prices.csv", {cache:"no-cache"}).then(r => { if (!r.ok) throw 0; return r.text(); })
  .then(t => load(t, "the live site")).catch(() => $("status").textContent = "Could not load prices.csv from here. Choose the file instead.");
$("apply").onclick = apply;
$("e-filter").oninput = draw;
$("undo").onclick = () => { data = JSON.parse(JSON.stringify(orig)); $("status").textContent = "All changes undone."; draw(); };
$("dl").onclick = download;
