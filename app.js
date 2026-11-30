if (window.top !== window.self) { document.documentElement.innerHTML = ""; throw new Error("framed"); }
{
const BASE_URL = "https://kanswam.github.io/tm-assets/";
const OUTLETS0 = ["Palladium (Velachery)", "T. Nagar", "Anna Nagar"];
const CATS = {REF:"Refrigeration",ICE:"Ice machines",BLD:"Blenders",HOT:"Cooking & heating",BEV:"Beverage machines & tea",PKG:"Sealing & packaging",DSH:"Dishwashing",DSP:"Screens & electronics",FIT:"Furniture & fit-out",BAR:"Bar tools",KSW:"Kitchen smallwares",SRV:"Serveware",OTH:"Other"};
const SVC = {REF:90,ICE:30,BLD:90,HOT:90,BEV:90,PKG:90,DSH:30,DSP:365};
const STATUSES = ["In service","Needs attention","Under repair","Out of service","Disposed"];
const LOGT = ["Service","Cleaning / descale","Fault reported","Repair","Note"];
const JSPDF = "vendor/jspdf.umd.min.js";
const ZX = "vendor/zxing.min.js";
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ls = {get(k,d){try{return localStorage.getItem(k)??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
let sb = null, ME = null, canWrite = false, USERS = {}, A = new Map(), LOGS = [], CFG = {outlets: OUTLETS0};
let view = "home", outletF = "All", sel = new Set(), selMode = false, listF = {q:"",o:"",c:"",s:""}, loaded = false;

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset()*6e4).toISOString().slice(0,10); };
const addDays = (s,n) => { const d = new Date(s+"T00:00:00Z"); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const diffDays = (a,b) => Math.round((new Date(a+"T00:00:00Z") - new Date(b+"T00:00:00Z"))/864e5);
const fmtD = s => s ? new Date(s+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}) : "—";
const inr = n => n ? "₹" + Math.round(n).toLocaleString("en-IN") : "—";
const loadJS = src => new Promise((ok,no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("load")); document.head.appendChild(s); });
const toast = (m) => { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = "none", 2600); };
const outlets = () => (CFG.outlets && CFG.outlets.length ? CFG.outlets : OUTLETS0);
const live = a => a.status !== "Disposed";
const isB = a => a && a.tag === "batch";
const stockOf = a => a.stock ? {...a.stock} : {[a.outlet || "Unassigned"]: +a.qty || 0};
const stockList = a => Object.entries(stockOf(a)).filter(([,q]) => q > 0);
const total = a => isB(a) ? stockList(a).reduce((s,[,q]) => s + q, 0) : 1;
const inOutlet = (a,o) => isB(a) ? (stockOf(a)[o] || 0) > 0 : a.outlet === o;
const whereTxt = a => isB(a) ? (stockList(a).map(([o,q]) => `${o} ${q}`).join(" · ") || "No stock") : a.outlet + (a.location ? " · " + a.location : "");
const receiptsOf = a => a.receipts || [];
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const outletOpts = (sel) => [...outlets(), "Unassigned"].map(o => `<option ${o===sel?"selected":""}>${esc(o)}</option>`).join("");
let prefill = null;

function due(a){
  if (!(a.serviceDays > 0) || !live(a)) return {k:"none", t:""};
  if (!a.lastService) return {k:"base", t:"No service baseline"};
  const nd = addDays(a.lastService, a.serviceDays), d = diffDays(nd, today());
  if (d < 0) return {k:"over", t:`Overdue ${-d}d`, nd};
  if (d <= 14) return {k:"soon", t:d === 0 ? "Due today" : `Due in ${d}d`, nd};
  return {k:"ok", t:`Next ${fmtD(nd)}`, nd};
}
const fault = a => a.status === "Needs attention" || a.status === "Under repair";
function pill(a){
  if (fault(a)) return `<span class="pill fault">${esc(a.status)}</span>`;
  if (a.status !== "In service") return `<span class="pill">${esc(a.status)}</span>`;
  if (isB(a)) return `<span class="pill">Batch ×${total(a)}</span>`;
  const d = due(a); return d.t ? `<span class="pill ${d.k}">${esc(d.t)}</span>` : "";
}
const parseScan = t => { const m = String(t||"").toUpperCase().match(/TM-[A-Z]{3}-[IL]-\d{4}/); return m ? m[0] : null; };
const assetURL = id => BASE_URL ? BASE_URL + "#" + id : id;

/* ---------- barcode + QR drawing ---------- */
function bars(id){ const o = {}; JsBarcode(o, id, {format:"CODE128"}); return o.encodings.map(e => e.data).join(""); }
function qrM(text){ const q = qrcode(0, "M"); q.addData(text); q.make(); return q; }
function qrSVG(text){
  const q = qrM(text), n = q.getModuleCount(); let p = "";
  for (let r=0;r<n;r++) for (let c=0;c<n;c++) if (q.isDark(r,c)) p += `M${c} ${r}h1v1h-1z`;
  return `<svg class="qr" viewBox="-2 -2 ${n+4} ${n+4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n+4}" height="${n+4}" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
}
function barSVG(id){
  const b = bars(id), n = b.length + 20; let p = "";
  for (let i=0;i<b.length;i++) if (b[i] === "1") p += `M${i+10} 0h1v10h-1z`;
  return `<svg class="bc" viewBox="0 0 ${n} 10" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${p}" fill="#000"/></svg>`;
}

/* ---------- label PDF ---------- */
const FMT = {
  thermal: {name:"Thermal roll 50 × 30 mm", page:[50,30], w:50, h:30, cols:1, rows:1, x0:0, y0:0, px:50, py:30},
  a4: {name:"A4 sheet, 24 per page (63.5 × 33.9 mm)", page:[210,297], w:63.5, h:33.9, cols:3, rows:8, x0:7.2, y0:12.9, px:66, py:33.9}
};
function drawLabel(doc, x, y, w, h, a){
  const m = 2, barH = h*0.22, qs = h - 2*m - barH - 1;
  const q = qrM(assetURL(a.id)), n = q.getModuleCount(), ms = qs/n;
  doc.setFillColor(0,0,0);
  for (let r=0;r<n;r++) for (let c=0;c<n;c++) if (q.isDark(r,c)) doc.rect(x+m+c*ms, y+m+r*ms, ms+0.01, ms+0.01, "F");
  const tx = x + m + qs + 2, tw = w - (tx - x) - m;
  doc.setFont("helvetica","bold"); doc.setFontSize(5.5); doc.setTextColor(90);
  doc.text("TAIWAN MAAMI ASSET", tx, y+m+0.3, {baseline:"top"});
  doc.setTextColor(0); doc.setFontSize(w > 55 ? 11 : 9.5);
  doc.text(a.id, tx, y+m+2.6, {baseline:"top"});
  doc.setFont("helvetica","normal"); doc.setFontSize(6.3);
  const nm = doc.splitTextToSize(a.name + (a.unitNote ? " · " + a.unitNote : ""), tw).slice(0,2);
  doc.text(nm, tx, y+m+7.4, {baseline:"top", lineHeightFactor:1.1});
  doc.setFontSize(5.6); doc.setTextColor(80);
  doc.text(doc.splitTextToSize(a.outlet === "Unassigned" ? CATS[a.cat] : a.outlet, tw)[0], tx, y+m+qs-2.2, {baseline:"top"});
  const b = bars(a.id), bw = w - 2*m, mw = bw/(b.length+20), by = y + h - m - barH;
  doc.setTextColor(0); doc.setFillColor(0,0,0);
  let i = 0; while (i < b.length){ if (b[i] === "1"){ let j=i; while (b[j] === "1") j++; doc.rect(x+m+(i+10)*mw, by, (j-i)*mw, barH, "F"); i=j; } else i++; }
}
async function labels(ids, fmtKey){
  try { if (!window.jspdf) await loadJS(JSPDF); } catch(e){ toast("Couldn't load the PDF tool — check connection"); return; }
  const f = FMT[fmtKey] || FMT.thermal, list = [];
  ids.map(i => A.get(i)).filter(Boolean).forEach(a => {
    if (!isB(a)) return list.push(a);
    const sl = stockList(a); if (!sl.length) return list.push(a);
    sl.forEach(([o]) => list.push({...a, outlet:o}));
  });
  const doc = new jspdf.jsPDF({unit:"mm", format:f.page, orientation:f.page[0] > f.page[1] ? "l" : "p"});
  const per = f.cols*f.rows;
  list.forEach((a,k) => {
    if (k && k % per === 0) doc.addPage(f.page, f.page[0] > f.page[1] ? "l" : "p");
    const s = k % per, x = f.x0 + (s % f.cols)*f.px, y = f.y0 + Math.floor(s/f.cols)*f.py;
    drawLabel(doc, x, y, f.w, f.h, a);
  });
  const name = list.length === 1 ? `label-${list[0].id}.pdf` : `labels-${list.length}-${today()}.pdf`;
  saveFile(name, doc.output("blob")); toast("Labels downloaded");
}
function labelSheet(ids){
  const f0 = ls.get("tm_fmt","thermal");
  openSheet(`<h3>Print ${ids.length} label${ids.length>1?"s":""}</h3>
  ${Object.entries(FMT).map(([k,f]) => `<label class="chk"><input type="radio" name="fmt" value="${k}" ${k===f0?"checked":""}>${f.name}</label>`).join("")}
  ${ids.some(i => isB(A.get(i)) && stockList(A.get(i)).length > 1) ? `<p style="font-size:14px">Batches held at more than one outlet get one label per outlet, for the bin or shelf there.</p>` : ""}
  <p class="mute" style="color:var(--mute);font-size:14px">Each label carries a QR code (opens the asset page from any phone camera) and a Code 128 barcode (for handheld scanners). Print at 100% scale.</p>
  <div class="row"><button data-close>Cancel</button><button class="pri" id="goLab">Download PDF</button></div>`);
  $("#goLab").onclick = () => { const k = document.querySelector("input[name=fmt]:checked").value; ls.set("tm_fmt",k); closeSheet(); labels(ids,k); };
}

/* ---------- scanning ---------- */
async function decodeFile(file){
  const bmp = await createImageBitmap(file);
  const sc = Math.min(1, 1600/Math.max(bmp.width,bmp.height)), c = document.createElement("canvas");
  c.width = bmp.width*sc|0; c.height = bmp.height*sc|0; c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  if ("BarcodeDetector" in window){ try { const r = await new BarcodeDetector({formats:["qr_code","code_128"]}).detect(c); if (r.length) return r[0].rawValue; } catch(e){} }
  if (!window.ZXing) await loadJS(ZX);
  const h = new Map(); h.set(ZXing.DecodeHintType.TRY_HARDER,true);
  h.set(ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.QR_CODE,ZXing.BarcodeFormat.CODE_128]);
  const res = await new ZXing.BrowserMultiFormatReader(h).decodeFromImageUrl(c.toDataURL("image/jpeg",.92));
  return res.getText();
}
function openScanned(raw){
  const id = parseScan(raw);
  if (!id) { toast("That code isn't a Taiwan Maami asset tag"); return; }
  if (!A.has(id)) { toast(id + " isn't in the register"); return; }
  location.hash = id;
}
$("#photo").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  toast("Reading code…");
  try { openScanned(await decodeFile(f)); } catch(err){ toast("No code found — get closer, fill the frame, avoid glare"); }
};
let kb = "", kt = 0;
document.addEventListener("keydown", e => {
  if (e.target.matches("input,textarea,select")) return;
  const now = Date.now(); if (now - kt > 80) kb = ""; kt = now;
  if (e.key === "Enter") { if (parseScan(kb)) openScanned(kb); kb = ""; } else if (e.key.length === 1) kb += e.key;
});

/* ---------- views ---------- */
function scanBox(focus){
  return `<section class="scanbox"><h1>Scan an asset tag</h1>
  <p>Scan with the camera, or type the ID. Handheld scanners type straight into the box.</p>
  <div class="row"><input id="scanIn" placeholder="TM-REF-I-0001" autocomplete="off" autocapitalize="characters" ${focus?"autofocus":""}>
  <button class="pri" id="cam">Scan with camera</button></div>
  <button class="link" id="snap">No live camera? Take a photo of the tag instead</button></section>`;
}
function bindScan(){
  const i = $("#scanIn"); if (!i) return;
  i.onkeydown = e => { if (e.key === "Enter") { openScanned(i.value); i.value = ""; } };
  $("#snap").onclick = () => $("#photo").click();
  $("#cam").onclick = liveScan;
}
let camReader = null;
function stopCam(){ try { camReader && camReader.reset(); } catch(e){} camReader = null; }
async function liveScan(){
  if (!navigator.mediaDevices?.getUserMedia) return $("#photo").click();
  openSheet(`<h3>Point at the tag</h3><video id="camv" playsinline muted></video><p style="color:var(--mute);font-size:14px">Hold the QR code or barcode inside the frame. It opens the item as soon as it reads.</p><div class="row"><button data-close>Close</button></div>`);
  try {
    if (!window.ZXing) await loadJS(ZX);
    const h = new Map(); h.set(ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.QR_CODE,ZXing.BarcodeFormat.CODE_128]);
    camReader = new ZXing.BrowserMultiFormatReader(h, 300);
    await camReader.decodeFromConstraints({video:{facingMode:"environment"}}, $("#camv"), (res) => {
      if (!res) return; const id = parseScan(res.getText()); if (!id) return;
      closeSheet(); openScanned(id);
    });
  } catch(e){ closeSheet(); toast("Camera not available — use Take a photo instead"); }
}
function home(focus){
  const pool = [...A.values()].filter(a => live(a) && (outletF === "All" || inOutlet(a, outletF)));
  const units = pool.filter(a => a.tag === "unit");
  const over = units.filter(a => a.status === "In service" && due(a).k === "over"), soon = units.filter(a => a.status === "In service" && due(a).k === "soon");
  const faults = pool.filter(fault), base = units.filter(a => due(a).k === "base");
  const att = [...faults, ...over, ...soon];
  const recent = LOGS.filter(l => outletF === "All" || (A.get(l.assetId) && inOutlet(A.get(l.assetId), outletF))).slice(0,8);
  return scanBox(focus) + `
  <div class="chips">${["All", ...outlets(), "Unassigned"].map(o => `<button class="${o===outletF?"on":""}" data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div>
  <div class="tiles">
    <button class="tile" data-s=""><b>${units.length}</b><span>Tagged units · ${pool.length-units.length} batches</span></button>
    <button class="tile r" data-s="over"><b>${over.length}</b><span>Service overdue</span></button>
    <button class="tile a" data-s="soon"><b>${soon.length}</b><span>Due in 14 days</span></button>
    <button class="tile r" data-s="fault"><b>${faults.length}</b><span>Faults open</span></button>
    <button class="tile" data-s="base"><b>${base.length}</b><span>No service baseline</span></button>
  </div>
  <h2>Needs attention</h2>
  <div class="list">${att.length ? att.map(card).join("") : `<div class="note">Nothing overdue or broken${outletF==="All"?"":" at "+esc(outletF)}. ${base.length?`${base.length} machines have no last-service date yet — log one service each to start the clock.`:""}</div>`}</div>
  <h2>Recent activity</h2>
  <div class="hist">${recent.length ? recent.map(l => logRow(l,true)).join("") : `<p style="color:var(--mute)">No services or faults logged yet.</p>`}</div>`;
}
function card(a){
  const chk = selMode ? `<input type="checkbox" data-sel="${esc(a.id)}" ${sel.has(a.id)?"checked":""} aria-label="Select ${esc(a.id)}">` : "";
  return `<a class="card" href="#${esc(a.id)}" data-id="${esc(a.id)}">${chk}<div><div class="id">${esc(a.id)}</div>
  <div class="nm">${esc(a.name)}${a.unitNote?` <span class="mt">· ${esc(a.unitNote)}</span>`:""}</div>
  <div class="mt">${esc(whereTxt(a))}</div></div>${pill(a)}</a>`;
}
function logRow(l, withId){
  const a = A.get(l.assetId);
  return `<div><b>${esc(l.type)}</b> · ${fmtD(l.date)}${withId?` · <a href="#${esc(l.assetId)}">${esc(l.assetId)}</a> ${esc(a?.name||"")}`:""}
  ${l.notes?`<p>${esc(l.notes)}</p>`:""}<p>${[l.by && "By "+esc(l.by), l.cost>0 && inr(l.cost), l.email && "logged by "+esc(USERS[l.email] || l.email)].filter(Boolean).join(" · ")}</p></div>`;
}
function assetsView(){
  const o = ["", ...outlets(), "Unassigned"], s = [["","All states"],["over","Overdue"],["soon","Due ≤14 days"],["fault","Faults open"],["base","No baseline"],["batch","Batches"],...STATUSES.map(x=>[x,x])];
  return `<div class="filters"><input id="fq" placeholder="Search ID, name, supplier, serial…" value="${esc(listF.q)}">
  <select id="fo" aria-label="Outlet">${o.map(x=>`<option value="${esc(x)}" ${x===listF.o?"selected":""}>${esc(x||"All outlets")}</option>`).join("")}</select>
  <select id="fc" aria-label="Category"><option value="">All categories</option>${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${k===listF.c?"selected":""}>${esc(v)}</option>`).join("")}</select>
  <select id="fs" aria-label="State">${s.map(([k,v])=>`<option value="${esc(k)}" ${k===listF.s?"selected":""}>${esc(v)}</option>`).join("")}</select></div>
  <div class="bar"><span class="mute" id="cnt"></span><span class="row" style="flex:none;gap:8px">${canWrite?`<button id="selT">${selMode?"Done":"Select"}</button>`:""}<button id="csv">Export CSV</button></span></div>
  <div class="list" id="list"></div>`;
}
function filtered(){
  const q = listF.q.trim().toLowerCase();
  return [...A.values()].filter(a => {
    if (listF.o && !inOutlet(a, listF.o)) return false;
    if (listF.c && a.cat !== listF.c) return false;
    const s = listF.s, d = due(a);
    if (s === "over" && !(a.status==="In service" && d.k==="over")) return false;
    if (s === "soon" && !(a.status==="In service" && d.k==="soon")) return false;
    if (s === "fault" && !fault(a)) return false;
    if (s === "base" && d.k !== "base") return false;
    if (s === "batch" && a.tag !== "batch") return false;
    if (STATUSES.includes(s) && a.status !== s) return false;
    if (!s && a.status === "Disposed") return false;
    if (q && ![a.id,a.name,a.spec,a.supplier,a.serial,a.location,a.invoice,...receiptsOf(a).map(r => r.invoice)].join(" ").toLowerCase().includes(q)) return false;
    return true;
  }).sort((x,y) => x.id.localeCompare(y.id));
}
function renderList(){
  const L = filtered(), el = $("#list"); if (!el) return;
  $("#cnt").textContent = `${L.length} asset${L.length===1?"":"s"}`;
  el.innerHTML = L.length ? L.map(card).join("") : `<div class="empty">${A.size ? "No assets match these filters." : "The register is empty — add your first asset."}</div>`;
  renderSelBar();
}
function renderSelBar(){
  const b = $("#selbar");
  if (!selMode || view !== "assets") { b.hidden = true; return; }
  b.hidden = false;
  b.innerHTML = `<div class="wrap"><b>${sel.size} selected</b><button id="sAll">All shown</button><button id="sMove" ${sel.size?"":"disabled"}>Move</button><button class="pri" id="sLab" ${sel.size?"":"disabled"}>Labels</button></div>`;
  $("#sAll").onclick = () => { filtered().forEach(a => sel.add(a.id)); renderList(); };
  $("#sLab").onclick = () => labelSheet([...sel]);
  $("#sMove").onclick = () => moveSheet([...sel]);
}
function detail(id){
  const a = A.get(id);
  if (!a) return `<div class="empty"><h2>${esc(id)}</h2><p>${loaded ? "This tag isn't in the register." : "Loading…"}</p><a class="btn" href="#home">Back</a></div>`;
  const d = due(a), logs = LOGS.filter(l => l.assetId === id), b = isB(a);
  const rows = [["Category",CATS[a.cat]||a.cat],["Source",a.src==="I"?"Imported":"Local purchase"],
    b ? ["Stock", `${total(a)} ${a.unit||"pcs"} — ${whereTxt(a)}`] : ["Outlet",a.outlet], ["Place in outlet",a.location],
    b ? ["Tag type","Batch — one ID for every piece of this item"] : ["Tag type","Individual unit"],["Model / spec",a.spec],["Serial no.",a.serial],["Supplier",a.supplier],
    b ? ["",""] : ["Invoice",a.invoice], b ? ["",""] : ["Bill of entry",a.boe], b ? ["",""] : ["Purchased",fmtD(a.purchaseDate)],
    [b ? "Latest cost per piece" : "Cost per unit",inr(a.cost)],["Warranty until",a.warrantyEnd?fmtD(a.warrantyEnd):""],
    ["Service every",a.serviceDays>0?`${a.serviceDays} days`:"Not scheduled"],["Last serviced",a.lastService?fmtD(a.lastService):""],["Next service",d.nd?fmtD(d.nd):""],["Notes",a.notes]].filter(r => r[1]);
  const acts = b
    ? `<button class="pri" data-act="stock">Add stock</button><button data-act="move">Move pieces</button><button data-act="writeoff">Write off</button>
       <button data-act="status">Status</button><button data-act="edit">Edit</button><button data-act="Note">Add note</button>`
    : `<button class="pri" data-act="Service">Log service</button><button data-act="Fault reported">Report fault</button><button data-act="Repair">Log repair</button>
       <button data-act="move">Move</button><button data-act="status">Status</button><button data-act="edit">Edit</button>`;
  const rc = b ? receiptsOf(a) : [];
  return `<div class="tag"><div class="plate">${qrSVG(assetURL(a.id))}<small>TAIWAN MAAMI ASSET</small><div class="id">${esc(a.id)}</div>
  <div class="nm">${esc(a.name)}${a.unitNote?` · ${esc(a.unitNote)}`:""}</div>${barSVG(a.id)}</div>
  <div class="st">${pill(a) || `<span class="pill">${esc(a.status)}</span>`}<span style="color:var(--mute)">${esc(whereTxt(a))}</span></div>
  ${canWrite?`<div class="acts">${acts}</div>`:""}
  <div class="acts" style="grid-template-columns:repeat(2,minmax(0,1fr))"><button class="dark" data-act="label">Print label${b && stockList(a).length > 1 ? "s" : ""}</button>${canWrite && !b ? `<button data-act="like">Add more like this</button>` : `<span></span>`}</div></div>
  <h3>Details</h3><table>${rows.map(([k,v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
  ${b ? `<h3>Purchases</h3><table>${rc.map(r => `<tr><td>${fmtD(r.date)}</td><td>${esc(r.qty)} pcs · ${inr(r.cost)} each · ${r.src==="L"?"Local":"Imported"}${r.supplier?" · "+esc(r.supplier):""}${r.invoice?" · Inv "+esc(r.invoice):""}</td></tr>`).join("")}</table>` : ""}
  <h3>History</h3><div class="hist">${logs.length ? logs.map(l => logRow(l,false)).join("") : `<p style="color:var(--mute)">Nothing logged yet.</p>`}</div>`;
}
function nextSeq(cat){ let m = 0; for (const a of A.values()) if (a.cat === cat) m = Math.max(m, +a.id.slice(-4)); return m + 1; }
const mkId = (cat, src, n) => `TM-${cat}-${src}-${String(n).padStart(4,"0")}`;
function form(a, pre){
  const e = !!a; a = a || {cat:"REF", src:"L", tag:"unit", outlet:outlets()[0], purchaseDate:today(), serviceDays:SVC.REF, qty:1, unit:"PCS", ...(pre||{})};
  const eb = e && isB(a);
  if (!e) a.purchaseDate = a.purchaseDate || today();
  const f = (id,lab,val,type="text",extra="") => `<div><label for="${id}">${lab}</label><input id="${id}" type="${type}" value="${esc(val??"")}" ${extra}></div>`;
  return `<h2>${e ? "Edit " + esc(a.id) : "Add equipment"}</h2>
  ${e ? `<p style="color:var(--mute)">Asset IDs are permanent, so category and source can't change. If something was registered wrongly, mark it Disposed and add it again.</p>` : `<div class="note" style="margin-top:0">New ID will be <span class="idprev" id="idp"></span></div>`}
  <form id="af">
  ${f("fn","Name *",a.name,"text","required autocomplete=off placeholder=\"e.g. Ice maker DY150\"")}
  ${e ? "" : `<div id="dup"></div>`}
  <div class="row"><div><label for="fcat">Category</label><select id="fcat" ${e?"disabled":""}>${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${k===a.cat?"selected":""}>${k} · ${esc(v)}</option>`).join("")}</select></div>
  <div><label for="fsrc">Source</label><select id="fsrc" ${e?"disabled":""}><option value="L" ${a.src==="L"?"selected":""}>L · Local purchase</option><option value="I" ${a.src==="I"?"selected":""}>I · Imported</option></select></div></div>
  <div class="row"><div><label for="ftag">Tagging</label><select id="ftag" ${e?"disabled":""}><option value="unit" ${a.tag==="unit"?"selected":""}>One tag per machine</option><option value="batch" ${a.tag==="batch"?"selected":""}>One tag for a batch (smallwares)</option></select></div>
  <div id="qwrap">${e ? (eb ? `<label>Stock</label><p style="margin:12px 0 0">${total(a)} pcs — change with Add stock, Move pieces or Write off</p>` : "") : f("fq2", a.tag==="batch" ? "Quantity in batch" : "How many?",1,"number","min=1 max=" + (a.tag==="batch" ? 100000 : 50))}</div></div>
  <div class="row">${eb ? `<input type="hidden" id="fo2" value="${esc(a.outlet||"Unassigned")}">` : `<div><label for="fo2">Outlet</label><select id="fo2">${outletOpts(a.outlet)}</select></div>`}
  ${f("floc","Place in outlet",a.location,"text","placeholder=\"Bar counter, kitchen line…\"")}</div>
  <div class="row">${f("fspec","Model / spec",a.spec)}${f("fser","Serial no.",a.serial)}</div>
  <div class="row">${f("fsup","Supplier",a.supplier)}${f("finv","Invoice no.",a.invoice)}</div>
  <div class="row">${f("fpd","Purchase date",a.purchaseDate,"date")}${f("fcost","Cost per unit (₹)",a.cost||"","number","min=0 step=1")}</div>
  <div class="row">${f("fsvc","Service every (days, 0 = none)",a.serviceDays??0,"number","min=0")}${f("flast","Last serviced",a.lastService,"date")}</div>
  <div class="row">${f("fwar","Warranty until",a.warrantyEnd,"date")}<div></div></div>
  <label for="fnotes">Notes</label><textarea id="fnotes">${esc(a.notes||"")}</textarea>
  <div class="row" style="margin-top:16px">${e?`<a class="btn" href="#${esc(a.id)}">Cancel</a>`:""}<button class="pri" type="submit" id="fsave">${e?"Save changes":"Add and create tags"}</button></div>
  </form>`;
}
function bindForm(a){
  const prev = () => { if (a) return; const c = $("#fcat").value, n = Math.max(1, +$("#fq2").value || 1), s = nextSeq(c);
    $("#idp").textContent = mkId(c, $("#fsrc").value, s) + (n > 1 && $("#ftag").value === "unit" ? ` → ${String(s+n-1).padStart(4,"0")}` : ""); };
  if (!a) {
    $("#fcat").onchange = () => { $("#fsvc").value = SVC[$("#fcat").value] || 0; prev(); };
    $("#ftag").onchange = () => { const b = $("#ftag").value === "batch"; $("#qwrap label").textContent = b ? "Quantity in batch" : "How many?"; if (b) $("#fsvc").value = 0; prev(); };
    $("#fsrc").oninput = prev; $("#fq2").oninput = prev; prev();
    const dup = () => {
      const n = norm($("#fn").value), el = $("#dup"); if (n.length < 4) { el.innerHTML = ""; return; }
      const hits = [...A.values()].filter(x => { if (!live(x)) return false; const m = norm(x.name); return m === n || (Math.min(m.length, n.length) >= 6 && (m.includes(n) || n.includes(m))); }).slice(0,5);
      el.innerHTML = hits.length ? `<div class="note dupbox"><b style="color:var(--ink)">Already on the register</b>${hits.map(x => `<div class="duprow"><span><span class="id">${esc(x.id)}</span> ${esc(x.name)}${x.spec?" · "+esc(x.spec):""}<br><small>${esc(whereTxt(x))}</small></span>${isB(x)?`<button type="button" class="pri" data-stock="${esc(x.id)}">Add stock to this ID</button>`:`<button type="button" data-like="${esc(x.id)}">Copy its details</button>`}</div>`).join("")}<p>Same smallware item = same ID: add the new pieces as stock. Each machine needs its own ID so its service history stays separate — copy the details and it gets the next number.</p></div>` : "";
      el.querySelectorAll("[data-stock]").forEach(bt => bt.onclick = () => { const id = bt.dataset.stock; location.hash = id; addStockSheet(id); });
      el.querySelectorAll("[data-like]").forEach(bt => bt.onclick = () => { prefill = likeOf(A.get(bt.dataset.like)); route(true); });
    };
    $("#fn").oninput = dup; dup();
  }
  $("#af").onsubmit = ev => { ev.preventDefault(); run("#fsave", async () => {
    const v = id => $(id).value.trim(), d = id => $(id).value || null;
    const base = {name:v("#fn"), location:v("#floc"), spec:v("#fspec"), serial:v("#fser"), supplier:v("#fsup"), invoice:v("#finv"),
      purchase_date:d("#fpd"), cost:$("#fcost").value === "" ? null : +$("#fcost").value, service_days:+$("#fsvc").value || 0,
      last_service:d("#flast"), warranty_end:d("#fwar"), notes:v("#fnotes")};
    if (!base.name) throw new Error("Name is required");
    if (a) {
      const {error} = await sb.from("asset_items").update(base).eq("id", a.id); if (error) throw error;
      if (!isB(a) && $("#fo2").value !== a.outlet) await sb.rpc("asset_move", {p_ids:[a.id], p_to:$("#fo2").value, p_location:"", p_by:byName()});
      await loadAll(); toast("Saved"); location.hash = a.id;
    } else {
      const tag = $("#ftag").value, n = Math.max(1, +$("#fq2").value || 1);
      const ids = await rpc("asset_create", {p:{...base, cat:$("#fcat").value, src:$("#fsrc").value, tag, outlet:$("#fo2").value,
        qty: tag === "batch" ? n : 1, unit:"PCS"}, p_count: tag === "unit" ? Math.min(50, n) : 1, p_by:byName()});
      doneSheet(ids);
    }
  }); };
}
function doneSheet(ids){
  openSheet(`<h3>${ids.length} asset${ids.length>1?"s":""} added</h3><p class="idprev">${ids.map(esc).join("<br>")}</p>
  <div class="row"><button id="dAnother">Add another</button><button class="pri" id="dLab">Print tags</button></div>`);
  $("#dAnother").onclick = () => { closeSheet(); route(true); };
  $("#dLab").onclick = () => { closeSheet(); labelSheet(ids); };
  location.hash = ids[0];
}
function setup(){
  const admin = canWrite;
  return `<h2>Setup</h2>
  <div class="note" style="margin-top:0">Signed in as <b style="color:var(--ink)">${esc(ME.full_name)}</b> (${esc(ME.email)}) · ${admin ? "Admin" : "Read-only (audit)"}
  <div class="row" style="margin-top:10px"><button id="pwChange" style="flex:none">Change password</button><button id="signOut" style="flex:none">Sign out</button></div></div>
  <h3>Outlets</h3><label for="outs">One per line</label><textarea id="outs" ${admin?"":"disabled"}>${esc(outlets().join("\n"))}</textarea>
  ${admin?`<div class="row" style="margin-top:10px"><button class="pri" id="saveOut" style="flex:none">Save outlets</button></div>`:""}
  <h3>Exports</h3><div class="row"><button id="csv2" style="flex:none">Register (CSV)</button><button id="csvLogs" style="flex:none">Service &amp; movement history (CSV)</button><button id="csvAudit" style="flex:none">Audit trail (CSV)</button></div>
  <h3>Audit trail</h3><p style="color:var(--mute);font-size:15px;margin-top:0">Every change to the register, who made it and when. Recorded by the database; nobody can edit or delete it from the app.</p>
  <div id="audit"><p style="color:var(--mute)">Loading…</p></div>
  <h3>Who has access</h3><div id="users"><p style="color:var(--mute)">Loading…</p></div>
  ${admin ? `<details class="note"><summary style="color:var(--ink);font-weight:600;cursor:pointer">Give someone access</summary>
    <p>1. In Supabase → MaamiTech project → Authentication → Users → Add user → Create new user: their email, a temporary password, tick Auto confirm.<br>2. Add them here. They'll be asked to set their own password at first sign-in.</p>
    <div class="row"><div><label for="nuE">Email</label><input id="nuE" type="email" autocomplete="off"></div><div><label for="nuN">Name</label><input id="nuN"></div></div>
    <label for="nuR">Access</label><select id="nuR"><option value="admin">Admin — full edit</option><option value="auditor">Read-only — view, exports, audit trail</option></select>
    <div class="row" style="margin-top:12px"><button class="pri" id="nuSave" style="flex:none">Add to allow-list</button></div></details>` : ""}
  <h3>How asset IDs work</h3>
  <p><span class="idprev">TM-REF-I-0003</span><br>Taiwan Maami · category · source (I imported, L local) · running number within the category. The ID never changes, even when a machine moves between outlets; the outlet is tracked separately and printed on the tag.</p>
  <table class="legend">${Object.entries(CATS).map(([k,v]) => `<tr><td>${k}</td><td>${esc(v)}${SVC[k]?` · default service every ${SVC[k]} days`:""}</td></tr>`).join("")}</table>
  <h3>What gets its own tag</h3>
  <p>Machines and anything costing ₹1,000 or more per unit get one tag each. Smallwares below that (shakers, jiggers, scoops, cutlery) get one tag per batch with per-outlet stock, which matches how you expense them.</p>
  <h3>Your name for logs</h3><input id="byName" value="${esc(ls.get("tm_by",""))}" placeholder="${esc(ME.full_name)}">`;
}
/* ---------- sheets (log, move, status) ---------- */
function openSheet(html, locked){ $("#sheetBody").innerHTML = html; $("#sheet").dataset.locked = locked ? "1" : ""; $("#sheet").classList.add("open"); }
function closeSheet(){ $("#sheet").classList.remove("open"); stopCam(); }
$("#sheet").onclick = e => { if ((e.target.id === "sheet" && !$("#sheet").dataset.locked) || e.target.closest("[data-close]")) closeSheet(); };
function logSheet(id, type){
  const a = A.get(id);
  openSheet(`<h3>${esc(type)} · ${esc(id)}</h3><p style="margin:0;color:var(--mute)">${esc(a.name)}</p>
  <label for="lt">Type</label><select id="lt">${LOGT.map(t=>`<option ${t===type?"selected":""}>${t}</option>`).join("")}</select>
  <div class="row"><div><label for="ld">Date</label><input id="ld" type="date" value="${today()}" max="${today()}"></div><div><label for="lc">Cost (₹)</label><input id="lc" type="number" min="0" placeholder="0"></div></div>
  <label for="lby">Done / reported by</label><input id="lby" value="${esc(byName())}" placeholder="Name or vendor">
  <label for="ln">Notes</label><textarea id="ln" placeholder="What was done, parts replaced, symptoms…"></textarea>
  <label class="chk"><input type="checkbox" id="lfix" ${type==="Repair"?"checked":""}>Back in service after this</label>
  <div class="row" style="margin-top:14px"><button data-close>Cancel</button><button class="pri" id="lsave">Save</button></div>`);
  $("#lsave").onclick = () => run("#lsave", async () => {
    const by = $("#lby").value.trim(); ls.set("tm_by", by);
    await rpc("asset_log_event", {p_id:id, p_type:$("#lt").value, p_date:$("#ld").value || today(), p_notes:$("#ln").value.trim(),
      p_cost:+$("#lc").value || 0, p_by:by, p_back_in_service:$("#lfix").checked});
    closeSheet(); toast("Logged");
  });
}
function likeOf(x){
  return {name:x.name, cat:x.cat, src:x.src, tag:x.tag, spec:x.spec, supplier:x.supplier, cost:x.cost, serviceDays:x.serviceDays, location:x.location, outlet:x.outlet==="Unassigned"?outlets()[0]:x.outlet, unit:x.unit};
}
function addStockSheet(id){
  const a = A.get(id); if (!a) return;
  openSheet(`<h3>Add stock · ${esc(id)}</h3><p style="margin:0;color:var(--mute)">${esc(a.name)}. Same ID and same label as before; ${total(a)} in stock now.</p>
  <div class="row"><div><label for="aq">Pieces received</label><input id="aq" type="number" min="1" inputmode="numeric" value="1"></div><div><label for="ao">Goes to</label><select id="ao">${outletOpts(stockList(a)[0]?.[0] || outlets()[0])}</select></div></div>
  <div class="row"><div><label for="ad">Date</label><input id="ad" type="date" value="${today()}"></div><div><label for="ac">Cost per piece (₹)</label><input id="ac" type="number" min="0" value="${esc(a.cost ?? "")}"></div></div>
  <div class="row"><div><label for="as">Bought as</label><select id="as"><option value="I" ${a.src==="I"?"selected":""}>Imported</option><option value="L" ${a.src==="L"?"selected":""}>Local purchase</option></select></div><div><label for="ai">Invoice / BoE no.</label><input id="ai"></div></div>
  <label for="asu">Supplier</label><input id="asu" value="${esc(a.supplier||"")}">
  <div class="row" style="margin-top:14px"><button data-close>Cancel</button><button class="pri" id="asave">Add stock</button></div>`);
  $("#asave").onclick = () => run("#asave", async () => {
    const q = Math.floor(+$("#aq").value); if (!(q > 0)) throw new Error("Enter how many pieces");
    await rpc("asset_stock_add", {p_id:id, p_outlet:$("#ao").value, p_qty:q, p_by:byName(),
      p_receipt:{date:$("#ad").value || today(), cost:$("#ac").value, src:$("#as").value, invoice:$("#ai").value.trim(), supplier:$("#asu").value.trim()}});
    closeSheet(); toast(`${q} added to ${id}`);
  });
}
function writeOffSheet(id){
  const a = A.get(id), sl = stockList(a); if (!sl.length) return toast("No stock to write off");
  openSheet(`<h3>Write off · ${esc(id)}</h3><p style="margin:0;color:var(--mute)">${esc(a.name)}</p>
  <div class="row"><div><label for="wf">From</label><select id="wf">${sl.map(([o,q]) => `<option value="${esc(o)}">${esc(o)} (${q})</option>`).join("")}</select></div><div><label for="wq">Pieces</label><input id="wq" type="number" min="1" inputmode="numeric" value="1"></div></div>
  <label for="wr">Reason</label><select id="wr"><option>Broken</option><option>Lost</option><option>Worn out</option><option>Stock count correction</option></select>
  <label for="wn">Notes</label><input id="wn">
  <div class="row" style="margin-top:14px"><button data-close>Cancel</button><button class="pri" id="wsave">Write off</button></div>`);
  $("#wsave").onclick = () => run("#wsave", async () => {
    const n = $("#wn").value.trim();
    await rpc("asset_stock_writeoff", {p_id:id, p_from:$("#wf").value, p_qty:Math.floor(+$("#wq").value), p_reason:$("#wr").value + (n ? ": " + n : ""), p_by:byName()});
    closeSheet(); toast("Written off");
  });
}
function moveBatchSheet(id){
  const a = A.get(id), sl = stockList(a); if (!sl.length) return toast("No stock to move");
  openSheet(`<h3>Move pieces · ${esc(id)}</h3><p style="margin:0;color:var(--mute)">${esc(a.name)} — ${esc(whereTxt(a))}</p>
  <div class="row"><div><label for="mf">From</label><select id="mf">${sl.map(([o,q]) => `<option value="${esc(o)}">${esc(o)} (${q})</option>`).join("")}</select></div>
  <div><label for="mq">Pieces to move</label><input id="mq" type="number" min="1" max="${sl[0][1]}" inputmode="numeric" value="${sl[0][1]}"></div></div>
  <label for="mo">To outlet</label><select id="mo">${outletOpts(outlets().find(o => o !== sl[0][0]))}</select>
  <div class="row" style="margin-top:14px"><button data-close>Cancel</button><button class="pri" id="msave">Move</button></div>`);
  $("#mf").onchange = () => { const n = stockOf(a)[$("#mf").value] || 0; $("#mq").value = n; $("#mq").max = n; };
  $("#msave").onclick = () => run("#msave", async () => {
    const t = $("#mo").value, q = Math.floor(+$("#mq").value);
    await rpc("asset_stock_move", {p_id:id, p_from:$("#mf").value, p_to:t, p_qty:q, p_by:byName()});
    closeSheet(); toast(`${q} moved to ${t}`);
  });
}
function moveSheet(ids){
  if (ids.length === 1 && isB(A.get(ids[0]))) return moveBatchSheet(ids[0]);
  const hasB = ids.some(i => isB(A.get(i)));
  openSheet(`<h3>Move ${ids.length > 1 ? ids.length + " assets" : esc(ids[0])}</h3>
  <label for="mo">To outlet</label><select id="mo">${outletOpts(outlets()[0])}</select>
  <label for="ml">Place in outlet (optional)</label><input id="ml" placeholder="Bar counter, kitchen line…">
  ${hasB ? `<p style="color:var(--mute);font-size:14px">Batches in this selection move in full. To move only some pieces, open the batch and use Move pieces.</p>` : ""}
  <div class="row" style="margin-top:14px"><button data-close>Cancel</button><button class="pri" id="msave">Move</button></div>`);
  $("#msave").onclick = () => run("#msave", async () => {
    const n = await rpc("asset_move", {p_ids:ids, p_to:$("#mo").value, p_location:$("#ml").value.trim(), p_by:byName()});
    closeSheet(); sel.clear(); toast(n ? `Moved ${n}` : "Nothing to move");
  });
}
function statusSheet(id){
  const a = A.get(id);
  openSheet(`<h3>Status · ${esc(id)}</h3>${STATUSES.map(s=>`<label class="chk"><input type="radio" name="st" value="${s}" ${s===a.status?"checked":""}>${s}</label>`).join("")}
  <label for="sn">Reason</label><input id="sn" placeholder="e.g. compressor failed, written off">
  <div class="row" style="margin-top:14px"><button data-close>Cancel</button><button class="pri" id="ssave">Save</button></div>`);
  $("#ssave").onclick = () => run("#ssave", async () => {
    const s = document.querySelector("input[name=st]:checked").value; if (s === a.status) return closeSheet();
    await rpc("asset_set_status", {p_id:id, p_status:s, p_reason:$("#sn").value.trim(), p_by:byName()});
    closeSheet(); toast("Updated");
  });
}
function csvOf(cols, rows){ const q = v => /[",\n]/.test(String(v??"")) ? `"${String(v).replace(/"/g,'""')}"` : String(v??""); return [cols.join(","), ...rows.map(r => r.map(q).join(","))].join("\n"); }
function exportCSV(){
  const cols = ["id","name","cat","src","tag","qty","unit","unitNote","outlet","location","status","spec","serial","supplier","invoice","boe","purchaseDate","cost","warrantyEnd","serviceDays","lastService","nextService","stockByOutlet","notes"];
  const rows = [...A.values()].sort((x,y)=>x.id.localeCompare(y.id)).map(a => cols.map(c => c==="nextService" ? (due(a).nd||"") : c==="stockByOutlet" ? (isB(a) ? whereTxt(a) : "") : c==="qty" ? total(a) : a[c]));
  saveFile(`taiwan-maami-assets-${today()}.csv`, new Blob([csvOf(cols, rows)], {type:"text/csv"}));
}
function exportLogsCSV(){
  const rows = LOGS.map(l => [l.date, l.assetId, A.get(l.assetId)?.name || "", l.type, l.notes, l.cost, l.by, l.email, l.at]);
  saveFile(`taiwan-maami-asset-history-${today()}.csv`, new Blob([csvOf(["date","asset_id","asset","type","notes","cost","done_by","logged_by","logged_at"], rows)], {type:"text/csv"}));
}
async function exportAuditCSV(){
  const {data, error} = await sb.from("asset_audit").select("*").order("changed_at", {ascending:false}).limit(10000);
  if (error) return toast("Couldn't load the audit trail");
  const rows = data.map(r => [r.changed_at, r.changed_by_email || "system", r.table_name, r.record_id, r.action, JSON.stringify(r.old_data), JSON.stringify(r.new_data)]);
  saveFile(`taiwan-maami-asset-audit-${today()}.csv`, new Blob([csvOf(["changed_at","changed_by","table","record","action","before","after"], rows)], {type:"text/csv"}));
}
/* ---------- routing ---------- */
function route(fresh){
  const h = decodeURIComponent(location.hash.slice(1));
  const prevView = view;
  if (/^TM-/i.test(h)) view = "detail"; else if (h.startsWith("edit-")) view = "edit"; else view = ["assets","add","setup","scan"].includes(h) ? h : "home";
  document.querySelectorAll("nav a").forEach(n => n.classList.toggle("on", n.dataset.v === view || (view==="detail" && n.dataset.v==="assets")));
  if (view !== "assets") { selMode = false; sel.clear(); }
  const m = $("#main");
  if (view === "home" || view === "scan") { m.innerHTML = home(view === "scan"); bindHome(); if (view === "scan" && fresh !== "data") $("#scanIn")?.focus(); }
  else if (view === "assets") { m.innerHTML = assetsView(); bindAssets(); renderList(); }
  else if (view === "detail") { m.innerHTML = detail(h.toUpperCase()); bindDetail(h.toUpperCase()); }
  else if (view === "add") { if (!canWrite) { m.innerHTML = `<div class="note">Your access is read-only. Ask Kannan if you need to add equipment.</div>`; } else { m.innerHTML = form(null, prefill); prefill = null; bindForm(null); } }
  else if (view === "edit") { const a = canWrite && A.get(h.slice(5).toUpperCase()); m.innerHTML = a ? form(a) : detail(h.slice(5).toUpperCase()); if (a) bindForm(a); }
  else if (view === "setup") { m.innerHTML = setup(); bindSetup(); }
  renderSelBar();
  if (fresh !== "data" && prevView !== view) scrollTo(0,0);
}
function bindHome(){
  bindScan();
  document.querySelectorAll(".chips button").forEach(b => b.onclick = () => { outletF = b.dataset.o; route("data"); });
  document.querySelectorAll(".tile").forEach(b => b.onclick = () => { listF = {q:"", o: outletF==="All"?"":outletF, c:"", s:b.dataset.s}; location.hash = "assets"; });
}
function bindAssets(){
  $("#fq").oninput = e => { listF.q = e.target.value; renderList(); };
  $("#fo").onchange = e => { listF.o = e.target.value; renderList(); };
  $("#fc").onchange = e => { listF.c = e.target.value; renderList(); };
  $("#fs").onchange = e => { listF.s = e.target.value; renderList(); };
  $("#csv").onclick = exportCSV;
  const st = $("#selT"); if (st) st.onclick = () => { selMode = !selMode; sel.clear(); st.textContent = selMode ? "Done" : "Select"; renderList(); };
  $("#list").onclick = e => {
    const c = e.target.closest(".card"); if (!c || !selMode) return;
    e.preventDefault(); const id = c.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id);
    const cb = c.querySelector("input"); if (cb) cb.checked = sel.has(id); renderSelBar();
  };
}
function bindDetail(id){
  document.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
    const k = b.dataset.act;
    if (k === "label") labelSheet([id]); else if (k === "move") moveSheet([id]); else if (k === "status") statusSheet(id);
    else if (k === "stock") addStockSheet(id); else if (k === "writeoff") writeOffSheet(id);
    else if (k === "like") { prefill = likeOf(A.get(id)); location.hash = "add"; }
    else if (k === "edit") location.hash = "edit-" + id; else logSheet(id, k);
  });
}
async function bindSetup(){
  const so = $("#saveOut");
  if (so) so.onclick = () => run("#saveOut", async () => {
    const list = $("#outs").value.split("\n").map(s => s.trim()).filter(Boolean);
    if (!list.length) throw new Error("Add at least one outlet");
    const {error} = await sb.from("asset_config").upsert({key:"outlets", value:list, updated_at:new Date().toISOString()}); if (error) throw error;
    await loadAll(); toast("Outlets saved");
  });
  $("#csv2").onclick = exportCSV; $("#csvLogs").onclick = exportLogsCSV; $("#csvAudit").onclick = exportAuditCSV;
  $("#byName").onchange = e => ls.set("tm_by", e.target.value.trim());
  $("#signOut").onclick = () => signOut();
  $("#pwChange").onclick = () => passwordSheet(false);
  const nu = $("#nuSave");
  if (nu) nu.onclick = () => run("#nuSave", async () => {
    const email = $("#nuE").value.trim().toLowerCase(), full_name = $("#nuN").value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !full_name) throw new Error("Enter an email and a name");
    const {error} = await sb.from("asset_users").insert({email, full_name, role:$("#nuR").value}); if (error) throw error;
    toast("Added to the allow-list"); bindSetup();
  });
  const [{data:users}, {data:aud}] = await Promise.all([
    sb.from("asset_users").select("email,full_name,role,active,user_id").order("full_name"),
    sb.from("asset_audit").select("changed_at,changed_by_email,table_name,record_id,action,old_data,new_data").order("changed_at",{ascending:false}).limit(150)]);
  if ($("#users")) $("#users").innerHTML = `<table>${(users||[]).map(u => `<tr><td>${esc(u.full_name)}<br><small>${esc(u.email)}</small></td><td>${u.role==="admin"?"Admin":"Read-only"}${u.active?"":" · <b>disabled</b>"}${u.user_id?"":" · not signed in yet"}
     ${canWrite && u.email !== ME.email ? `<br><button class="mini" data-toggle="${esc(u.email)}" data-on="${u.active?1:0}">${u.active?"Disable":"Enable"}</button>` : ""}</td></tr>`).join("")}</table>`;
  document.querySelectorAll("[data-toggle]").forEach(b => b.onclick = async () => {
    const {error} = await sb.from("asset_users").update({active: b.dataset.on !== "1"}).eq("email", b.dataset.toggle);
    toast(error ? "Couldn't change access" : "Access updated"); bindSetup();
  });
  if ($("#audit")) $("#audit").innerHTML = (aud && aud.length) ? `<div class="hist">${aud.map(auditRow).join("")}</div>` : `<p style="color:var(--mute)">No changes yet.</p>`;
}
function auditRow(r){
  const who = r.changed_by_email ? (USERS[r.changed_by_email] || r.changed_by_email) : "System / migration";
  let what = r.action === "INSERT" ? "created" : r.action === "DELETE" ? "deleted" : "changed";
  if (r.action === "UPDATE" && r.old_data && r.new_data) {
    const skip = new Set(["updated_at","updated_by"]);
    const ch = Object.keys(r.new_data).filter(k => !skip.has(k) && JSON.stringify(r.old_data[k]) !== JSON.stringify(r.new_data[k]));
    what = ch.length ? "changed " + ch.map(k => k === "stock" ? `stock ${fmtStock(r.old_data[k])} → ${fmtStock(r.new_data[k])}` : `${k} ${r.old_data[k] ?? "—"} → ${r.new_data[k] ?? "—"}`).join("; ") : "touched";
  }
  if (r.table_name === "asset_logs" && r.new_data) what = `logged ${r.new_data.type}: ${r.new_data.notes || ""}`;
  return `<div><b>${esc(r.record_id || r.new_data?.asset_id || "")}</b> · ${esc(new Date(r.changed_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}))}<p>${esc(who)} ${esc(what)}</p></div>`;
}
const fmtStock = s => s ? Object.entries(s).filter(([,q]) => q > 0).map(([o,q]) => `${o} ${q}`).join(", ") || "0" : "—";
document.querySelector("nav a.scan").addEventListener("click", () => { if (matchMedia("(pointer:coarse)").matches && ME) liveScan(); });
addEventListener("hashchange", () => { if (ME) route(); });

/* ---------- data + auth ---------- */
const SB_URL = "https://ouktqqgmipygehhakoie.supabase.co", SB_KEY = "sb_publishable_4eJK7UvDXTOTGQsU0JV7Dg_M9z9BuiH";
sb = supabase.createClient(SB_URL, SB_KEY, {auth:{persistSession:true, autoRefreshToken:true, detectSessionInUrl:false}});
const byName = () => ls.get("tm_by","") || ME?.full_name || "";
function saveFile(name, blob){ const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
async function rpc(fn, args){ const {data, error} = await sb.rpc(fn, args); if (error) throw error; await loadAll(); return data; }
async function run(btnSel, fn){
  const b = $(btnSel); if (b) b.disabled = true;
  try { await fn(); } catch(e){ toast(niceErr(e)); if (b && document.contains(b)) b.disabled = false; }
}
function niceErr(e){
  const m = (e && (e.message || e.error_description)) || "";
  if (/JWT|session|not authenticated/i.test(m)) return "Your session expired — sign in again";
  if (/admin access required|permission denied|42501/i.test(m + (e.code||""))) return "Your access is read-only";
  if (/Failed to fetch|NetworkError/i.test(m)) return "No connection — try again";
  return m.replace(/^.*?exception:\s*/i, "") || "Something went wrong";
}
const fromRow = r => ({...r, unitNote:r.unit_note, purchaseDate:r.purchase_date, serviceDays:r.service_days, lastService:r.last_service,
  warrantyEnd:r.warranty_end, cost: r.cost == null ? null : +r.cost, receipts: Array.isArray(r.receipts) && r.receipts.length ? r.receipts : null});
async function loadAll(){
  const [it, lg, cf, us] = await Promise.all([
    sb.from("asset_items").select("*").order("id").range(0, 9999),
    sb.from("asset_logs").select("id,asset_id,type,date,notes,cost,by_name,created_at,created_by_email").order("date",{ascending:false}).order("created_at",{ascending:false}).range(0, 4999),
    sb.from("asset_config").select("key,value"),
    sb.from("asset_users").select("email,full_name")]);
  if (it.error) throw it.error;
  A = new Map(it.data.map(r => [r.id, fromRow(r)]));
  LOGS = (lg.data || []).map(r => ({id:r.id, assetId:r.asset_id, type:r.type, date:r.date, notes:r.notes, cost:+r.cost, by:r.by_name, email:r.created_by_email, at:r.created_at}));
  const o = (cf.data || []).find(r => r.key === "outlets"); if (o) CFG.outlets = o.value;
  USERS = Object.fromEntries((us.data || []).map(u => [u.email, u.full_name]));
  loaded = true; $("#conn").textContent = `${A.size} on register`;
  if (view === "assets") renderList(); else if (view === "home" || view === "detail") route("data");
}
function showApp(on){ document.body.classList.toggle("authed", on); $("#auth").hidden = on; }
function authView(msg){
  showApp(false);
  $("#auth").innerHTML = `<form id="lf" class="login"><div class="lmark">TM</div><h1>Asset register</h1><p>Thamarai Foods and Trading · authorised staff only</p>
    ${msg ? `<div class="err">${esc(msg)}</div>` : ""}
    <label for="le">Email</label><input id="le" type="email" autocomplete="username" required>
    <label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" required>
    <button class="pri" id="lgo" type="submit" style="width:100%;margin-top:16px">Sign in</button>
    <p class="small">Forgot your password? Ask Kannan to reset it.</p></form>`;
  $("#lf").onsubmit = async ev => {
    ev.preventDefault(); $("#lgo").disabled = true;
    const {error} = await sb.auth.signInWithPassword({email:$("#le").value.trim(), password:$("#lp").value});
    if (error) { authView(/invalid/i.test(error.message) ? "Email or password is wrong" : error.message); return; }
    await afterSignIn();
  };
}
async function afterSignIn(){
  const {data, error} = await sb.rpc("asset_claim");
  if (error || !data) { await sb.auth.signOut(); authView("This account doesn't have access to the asset register."); return; }
  ME = data; canWrite = ME.role === "admin";
  document.body.classList.toggle("ro", !canWrite);
  if (ME.must_change_password) { showApp(false); $("#auth").innerHTML = ""; passwordSheet(true); return; }
  showApp(true);
  try { await loadAll(); } catch(e){ toast(niceErr(e)); }
  route();
}
function passwordSheet(forced){
  openSheet(`<h3>${forced ? "Set your own password" : "Change password"}</h3>
  ${forced ? `<p style="color:var(--mute)">First sign-in: replace the temporary password before you continue.</p>` : ""}
  <label for="p1">New password (at least 10 characters)</label><input id="p1" type="password" autocomplete="new-password" minlength="10">
  <label for="p2">Repeat it</label><input id="p2" type="password" autocomplete="new-password">
  <div class="row" style="margin-top:14px">${forced ? `<button id="pOut">Sign out</button>` : `<button data-close>Cancel</button>`}<button class="pri" id="pSave">Save password</button></div>`, forced);
  if (forced) $("#pOut").onclick = () => { closeSheet(); signOut(); };
  $("#pSave").onclick = () => run("#pSave", async () => {
    const p = $("#p1").value;
    if (p.length < 10) throw new Error("Use at least 10 characters");
    if (p !== $("#p2").value) throw new Error("The two passwords don't match");
    const {error} = await sb.auth.updateUser({password:p}); if (error) throw error;
    await sb.rpc("asset_password_changed");
    closeSheet(); toast("Password saved");
    if (forced) { ME.must_change_password = false; afterSignIn(); }
  });
}
async function signOut(){ try { await sb.auth.signOut(); } catch(e){} ME = null; A = new Map(); LOGS = []; authView("Signed out."); }
// sign out after 30 minutes without activity
let idleT; const idle = () => { clearTimeout(idleT); idleT = setTimeout(() => { if (ME) signOut().then(() => authView("Signed out after 30 minutes without activity.")); }, 30*60*1000); };
["click","keydown","touchstart"].forEach(ev => addEventListener(ev, idle, {passive:true})); idle();
(async () => {
  const {data:{session}} = await sb.auth.getSession();
  if (session) await afterSignIn(); else authView();
})();
}
