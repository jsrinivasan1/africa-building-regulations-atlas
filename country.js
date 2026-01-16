/* Country dashboard (v4) — loads data/countries/<ISO3>.json and renders a filterable table */

const STATE = {
  iso3: null,
  data: null
};

function qs(name){
  const p = new URLSearchParams(location.search);
  return p.get(name);
}
function el(id){ return document.getElementById(id); }
function safe(v){
  return (v===null || v===undefined || String(v).trim()==="") ? "—" : String(v);
}

function downloadText(filename, text){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type:"application/json;charset=utf-8"}));
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function uniq(arr){
  return Array.from(new Set(arr)).sort((a,b)=> String(a).localeCompare(String(b)));
}

function fillSelect(selectEl, options, selected){
  selectEl.innerHTML = options.map(o => `<option value="${o}">${o}</option>`).join("");
  if (selected && options.includes(selected)) selectEl.value = selected;
}

function computeCoverage(items){
  const c = {Yes:0, No:0, "No Data":0, Value:0, Other:0};
  items.forEach(x => {
    const v = String(x.value||"").trim();
    if (v === "Yes") c.Yes++;
    else if (v === "No") c.No++;
    else if (v === "No Data") c["No Data"]++;
    else if (v) c.Value++;
    else c.Other++;
  });
  return c;
}

function renderStats(items){
  const statsRow = el("statsRow");
  const cov = computeCoverage(items);

  const byTheme = {};
  items.forEach(x => byTheme[x.theme] = (byTheme[x.theme]||0)+1);

  const covCards = `
    <div class="miniCard"><div class="miniCardTop">Yes</div><div class="miniCardBig">${cov.Yes}</div><div class="miniCardSub muted">flags</div></div>
    <div class="miniCard"><div class="miniCardTop">No</div><div class="miniCardBig">${cov.No}</div><div class="miniCardSub muted">flags</div></div>
    <div class="miniCard"><div class="miniCardTop">No Data</div><div class="miniCardBig">${cov["No Data"]}</div><div class="miniCardSub muted">flags</div></div>
    <div class="miniCard"><div class="miniCardTop">Other values</div><div class="miniCardBig">${cov.Value}</div><div class="miniCardSub muted">numbers/text</div></div>
  `;

  const themeCards = Object.keys(byTheme).sort().map(k => `
    <div class="miniCard">
      <div class="miniCardTop">${safe(k)}</div>
      <div class="miniCardBig">${byTheme[k]}</div>
      <div class="miniCardSub muted">rows</div>
    </div>
  `).join("");

  statsRow.innerHTML = `<div class="miniGrid wide">${covCards}</div><div class="miniGrid">${themeCards}</div>`;
}

function renderTable(items){
  const body = el("rowsBody");
  body.innerHTML = items.map(x => `
    <tr>
      <td>${safe(x.theme)}</td>
      <td>${safe(x.topic)}</td>
      <td>${safe(x.indicator)}</td>
      <td><span class="pill mini">${safe(x.value)}</span></td>
      <td class="muted">${safe(x.source)}</td>
    </tr>
  `).join("");
  el("countBadge").textContent = `${items.length} indicators shown`;
}

function applyFilters(){
  const theme = el("themeSelect").value;
  const topic = el("subTopicSelect").value;
  const q = (el("searchInput").value || "").trim().toLowerCase();

  let items = (STATE.data?.flat_indicators || []).slice();

  if (theme !== "All topics") items = items.filter(x => x.theme === theme);
  if (topic !== "All topics") items = items.filter(x => x.topic === topic);

  if (q){
    items = items.filter(x =>
      String(x.indicator||"").toLowerCase().includes(q) ||
      String(x.source||"").toLowerCase().includes(q) ||
      String(x.value||"").toLowerCase().includes(q)
    );
  }

  renderStats(items);
  renderTable(items);
}

function buildFilters(){
  const items = STATE.data.flat_indicators || [];
  const themes = uniq(items.map(x => x.theme));
  const themeOptions = ["All topics", ...themes];

  const initialTheme = qs("theme") && themeOptions.includes(qs("theme")) ? qs("theme") : "All topics";
  fillSelect(el("themeSelect"), themeOptions, initialTheme);

  function refreshTopics(){
    const selectedTheme = el("themeSelect").value;
    let scope = items;
    if (selectedTheme !== "All topics") scope = items.filter(x => x.theme === selectedTheme);
    const topics = uniq(scope.map(x => x.topic));
    fillSelect(el("subTopicSelect"), ["All topics", ...topics], "All topics");
  }

  refreshTopics();

  el("themeSelect").addEventListener("change", ()=>{ refreshTopics(); applyFilters(); });
  el("subTopicSelect").addEventListener("change", applyFilters);
  el("searchInput").addEventListener("input", applyFilters);

  el("downloadCountryBtn").addEventListener("click", ()=> {
    downloadText(`${STATE.iso3}.json`, JSON.stringify(STATE.data, null, 2));
  });

  applyFilters();
}

async function init(){
  STATE.iso3 = (qs("iso3") || "RWA").toUpperCase();
  const url = `data/countries/${encodeURIComponent(STATE.iso3)}.json`;

  try{
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    STATE.data = await res.json();

    el("crumbCountry").textContent = safe(STATE.data.country || STATE.iso3);
    el("countryTitle").textContent = `${safe(STATE.data.country || STATE.iso3)} — Indicator inventory`;
    el("countrySubtitle").textContent = `From: ${safe(STATE.data.source_file || "workbook")}`;
    el("updatedBadge").textContent = `Updated: ${safe(STATE.data.generated)}`;
    el("coverageBadge").textContent = `Rows: ${(STATE.data.flat_indicators||[]).length}`;

    buildFilters();
  }catch(err){
    console.error(err);
    el("countryTitle").textContent = "Country dashboard not available";
    el("countrySubtitle").textContent = `Missing file: ${url}`;
    el("coverageBadge").textContent = "Rows: —";
    el("updatedBadge").textContent = "Updated: —";
    el("rowsBody").innerHTML = `<tr><td colspan="5" class="muted">No data found for this country in the mockup.</td></tr>`;
    el("countBadge").textContent = "0 indicators shown";
  }
}

init();
