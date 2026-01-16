/* Africa Building Regulations Atlas — mockup logic (v5)
   - Clickable Africa map (GeoJSON admin-0 boundaries)
   - Dropdowns: Country + Topic (theme)
   - Rwanda demo data loaded from data/countries/RWA.json (generated from cleaned workbook)
*/

const STATE = {
  africaGeoJson: null,
  layersByISO3: new Map(),
  selectedISO3: null,
  selectedTheme: "All topics",
  countryCache: new Map()
};

const DEMO_ISO3 = "RWA";

function el(id){ return document.getElementById(id); }

function safe(v){
  if(v === null || v === undefined) return "—";
  const s = String(v).trim();
  return s === "" ? "—" : s;
}

function fetchJSON(path){
  return fetch(path).then(r => {
    if(!r.ok) throw new Error(`Failed to load ${path}: ${r.status}`);
    return r.json();
  });
}

function labelForFeature(props){
  const name = props.ADMIN || props.NAME_EN || props.NAME || "Country";
  const iso3 = props.ISO_A3 || props.ADM0_A3 || "";
  return iso3 ? `${name} (${iso3})` : name;
}

function isoForFeature(props){
  return props.ISO_A3 || props.ADM0_A3 || "";
}

function isAfricaFeature(f){
  const p = f.properties || {};
  const iso3 = isoForFeature(p);
  return iso3 && iso3 !== "ATA";
}

function styleForISO(iso3){
  const hasData = iso3 === DEMO_ISO3;
  const base = {
    weight: 1,
    opacity: 1,
    color: "rgba(100,116,139,0.70)",
    fillOpacity: 0.78
  };
  if(hasData){
    return { ...base, fillColor: "rgba(22,163,74,0.25)", color: "rgba(22,163,74,0.65)" };
  }
  return { ...base, fillColor: "rgba(148,163,184,0.20)" };
}

function styleSelected(){
  return {
    weight: 2,
    color: "rgba(37,99,235,0.95)",
    fillColor: "rgba(37,99,235,0.18)",
    fillOpacity: 0.88
  };
}

function makeMap(){
  const map = L.map("map", {
    zoomControl: true,
    minZoom: 2,
    maxZoom: 8
  });

  // Light basemap (fallback: outlines still clickable even if tiles fail)
  const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
    opacity: 0.9
  });
  tiles.on("tileerror", () => console.warn("Basemap tiles failed to load; continuing without tiles."));
  tiles.addTo(map);

  const bounds = L.latLngBounds(L.latLng(-40, -30), L.latLng(40, 60));
  map.fitBounds(bounds.pad(0.06));

  return map;
}

function populateCountrySelect(features){
  const select = el("countrySelect");
  const opts = [{ value: "", label: "Select a country…" }];

  features
    .filter(isAfricaFeature)
    .map(f => ({ iso3: isoForFeature(f.properties), label: labelForFeature(f.properties) }))
    .filter(x => x.iso3)
    .sort((a,b) => a.label.localeCompare(b.label))
    .forEach(x => opts.push({ value: x.iso3, label: x.label }));

  select.innerHTML = opts.map(o => `<option value="${o.value}">${o.label}</option>`).join("");
  select.addEventListener("change", () => {
    setSelectedCountry(select.value || null, { from: "dropdown" });
  });
}

function populateTopicSelect(themes){
  const select = el("topicSelect");
  const opts = themes.map(t => `<option value="${t}">${t}</option>`).join("");
  select.innerHTML = opts;
  select.value = STATE.selectedTheme;
  select.addEventListener("change", () => {
    STATE.selectedTheme = select.value;
    refreshPanels();
  });
}

async function loadCountryData(iso3){
  if(STATE.countryCache.has(iso3)) return STATE.countryCache.get(iso3);

  // Only Rwanda is packaged with demo data in this mockup.
  if(iso3 !== DEMO_ISO3) return null;

  const data = await fetchJSON(`data/countries/${iso3}.json`);
  STATE.countryCache.set(iso3, data);
  return data;
}

function setSelectedCountry(iso3, meta={}) {
  STATE.selectedISO3 = iso3;

  // Update dropdown selection if needed
  const select = el("countrySelect");
  if(select && select.value !== (iso3 || "")) select.value = iso3 || "";

  // Update map styles
  STATE.layersByISO3.forEach((layer, key) => {
    layer.setStyle(styleForISO(key));
  });

  if(iso3 && STATE.layersByISO3.has(iso3)){
    const layer = STATE.layersByISO3.get(iso3);
    layer.setStyle({ ...styleForISO(iso3), ...styleSelected() });
    try { layer.bringToFront(); } catch(e){}
  }

  refreshPanels();
}

function badgeForValue(v){
  const s = String(v || "").trim().toLowerCase();
  if(s === "yes") return { cls: "badge good", label: "Yes" };
  if(s === "no") return { cls: "badge warn", label: "No" };
  if(s === "no data" || s === "nodata") return { cls: "badge soon", label: "No Data" };
  return { cls: "badge soon", label: safe(v) };
}

function uniqueSources(items){
  const set = new Set();
  items.forEach(x => {
    const src = (x.source || "").trim();
    if(src) set.add(src);
  });
  return Array.from(set);
}

function filterIndicators(data){
  if(!data) return [];
  const all = data.flat_indicators || [];
  if(STATE.selectedTheme === "All topics") return all;
  return all.filter(x => x.theme === STATE.selectedTheme);
}

async function refreshPanels(){
  const openBtn = el("openCountryBtn");
  const topicSelect = el("topicSelect");
  const summarySub = el("summarySub");
  const summaryItems = el("summaryItems");
  const sourcesList = el("sourcesList");
  const kpiRow = el("kpiRow");
  const kpiIndicators = el("kpiIndicators");
  const kpiSources = el("kpiSources");

  // Reset UI
  summaryItems.innerHTML = "";
  sourcesList.innerHTML = `<li class="muted">Select Rwanda to view sources extracted from the cleaned workbook.</li>`;
  kpiRow.hidden = true;

  if(!STATE.selectedISO3){
    summarySub.textContent = "Select a country to view topic indicators.";
    topicSelect.disabled = true;
    openBtn.disabled = true;
    return;
  }

  // Non-demo countries
  if(STATE.selectedISO3 !== DEMO_ISO3){
    summarySub.textContent = "No data in this mockup build (coming soon).";
    topicSelect.disabled = true;
    openBtn.disabled = true;
    return;
  }

  const data = await loadCountryData(DEMO_ISO3);
  const themes = ["All topics", ...(data.themes || []).map(t => t.name)];
  topicSelect.disabled = false;

  // Ensure topic select is populated once we have data
  if(topicSelect.options.length === 0){
    populateTopicSelect(themes);
  }else{
    // If themes changed (unlikely here), repopulate
    const current = Array.from(topicSelect.options).map(o => o.value);
    const want = themes;
    if(current.join("|") !== want.join("|")){
      populateTopicSelect(themes);
    }
  }

  // If current selected theme is not in list, reset.
  if(!themes.includes(STATE.selectedTheme)){
    STATE.selectedTheme = "All topics";
    topicSelect.value = STATE.selectedTheme;
  }

  openBtn.disabled = false;
  openBtn.onclick = () => {
    const url = `country.html?iso3=${encodeURIComponent(DEMO_ISO3)}`;
    window.location.href = url;
  };

  const items = filterIndicators(data);
  const srcs = uniqueSources(items);

  summarySub.textContent = (STATE.selectedTheme === "All topics")
    ? `Showing ${items.length} indicators across all topics (Rwanda).`
    : `Showing ${items.length} indicators under: ${STATE.selectedTheme} (Rwanda).`;

  kpiRow.hidden = false;
  kpiIndicators.textContent = String(items.length);
  kpiSources.textContent = String(srcs.length);

  // Preview list (top 10)
  const preview = items.slice(0, 10);
  summaryItems.innerHTML = preview.map(x => {
    const b = badgeForValue(x.value);
    return `
      <div class="item">
        <div class="item-top">
          <div class="item-title">${safe(x.indicator)}</div>
          <div class="${b.cls}">${b.label}</div>
        </div>
        <div class="item-sub">Source: ${safe(x.source)} • Topic: ${safe(x.topic)}</div>
      </div>
    `;
  }).join("");

  // Sources list (top 10, de-duplicated)
  const topSources = srcs.slice(0, 10);
  sourcesList.innerHTML = topSources.map(s => `<li>${safe(s)}</li>`).join("");
  if(srcs.length > topSources.length){
    sourcesList.innerHTML += `<li class="muted">+ ${srcs.length - topSources.length} more</li>`;
  }
}

async function init(){
  const map = makeMap();

  // Load Africa countries
  const africa = await fetchJSON("data/africa_admin0.geojson");
  STATE.africaGeoJson = africa;

  // Populate country dropdown
  populateCountrySelect(africa.features || []);

  // Start with topic dropdown disabled until country chosen
  el("topicSelect").innerHTML = `<option>All topics</option>`;
  el("topicSelect").disabled = true;

  // Add polygons
  const geoLayer = L.geoJSON(africa, {
    filter: isAfricaFeature,
    style: (f) => styleForISO(isoForFeature(f.properties || {})),
    onEachFeature: (feature, layer) => {
      const props = feature.properties || {};
      const iso3 = isoForFeature(props);
      if(!iso3) return;

      STATE.layersByISO3.set(iso3, layer);

      layer.bindTooltip(labelForFeature(props), { sticky: true, direction: "top" });

      layer.on("mouseover", () => {
        if(STATE.selectedISO3 !== iso3){
          layer.setStyle({ weight: 2, color: "rgba(37,99,235,0.65)", fillOpacity: 0.85 });
        }
      });
      layer.on("mouseout", () => {
        if(STATE.selectedISO3 !== iso3){
          layer.setStyle(styleForISO(iso3));
        }
      });
      layer.on("click", () => setSelectedCountry(iso3, { from: "map" }));
    }
  }).addTo(map);

  // Auto-select Rwanda in demo to show “something works”
  setSelectedCountry(DEMO_ISO3, { from: "init" });
}

init().catch(err => {
  console.error(err);
  const sub = el("summarySub");
  if(sub) sub.textContent = "Unexpected error during startup. Open the browser console for details.";
});
