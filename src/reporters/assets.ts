export const REPORT_CSS = `
:root {
  --ground: #eef0f8; --sheet: #ffffff; --ink: #1d1a3a; --soft: #5a5880;
  --rule: #d3d6e8; --thread: #3a3dbd; --pale: #a3a7d9; --alert: #96600a;
}
@media (prefers-color-scheme: dark) {
  :root {
    --ground: #17152c; --sheet: #211e3d; --ink: #eceafb; --soft: #aeabd0;
    --rule: #3a3660; --thread: #9c9fff; --pale: #625f9c; --alert: #f0b54a;
  }
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  margin: 0; background: var(--ground); color: var(--ink);
  font: 1rem/1.55 Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif;
}
main { max-width: 1120px; margin: 0 auto; padding: 56px 24px 72px; }
h1 { margin: 0 0 8px; font-size: clamp(1.9rem, 4.5vw, 3rem); line-height: 1.12; font-weight: 600; letter-spacing: -0.02em; text-wrap: balance; }
h2 { margin: 0 0 4px; font-size: 1.35rem; line-height: 1.25; font-weight: 600; }
h3 { margin: 20px 0 4px; font-size: 1rem; font-weight: 600; }
p { margin: 0; max-width: 72ch; }
section { margin-top: 56px; }
.note, footer, #summary { color: var(--soft); }
code { font: 0.84rem/1.45 ui-monospace, "Cascadia Code", Menlo, Consolas, monospace; overflow-wrap: anywhere; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; text-align: left; }
:focus-visible { outline: 3px solid var(--thread); outline-offset: 3px; border-radius: 2px; }
.scroll { overflow-x: auto; }
table { border-collapse: collapse; }
th { font-weight: 600; text-align: left; }

.legend { display: flex; flex-wrap: wrap; gap: 4px 28px; margin: 14px 0 20px; padding: 0; list-style: none; font-size: 0.92rem; }
.knot { display: inline-block; width: 14px; height: 14px; border-radius: 50%; vertical-align: -2px; }
.knot.ownership { background: var(--thread); }
.knot.supporting { background: var(--ground); border: 3px solid var(--pale); }

#chart { background: var(--sheet); }
#chart th, #chart td { padding: 0; }
#chart thead th { vertical-align: bottom; height: 190px; }
#chart thead button { display: block; width: 44px; margin: 0 auto; padding: 10px; max-height: 210px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; writing-mode: vertical-rl; transform: rotate(180deg); }
#chart thead button:hover, #chart thead button[aria-pressed="true"] { color: var(--thread); text-decoration: underline; text-underline-offset: 4px; }
#chart .corner, #chart tbody th { position: sticky; left: 0; z-index: 2; background: var(--sheet); width: 520px; min-width: 210px; max-width: 520px; padding: 10px 20px; }
#chart tbody th { font-weight: 400; border-top: 1px solid var(--rule); }
#chart tbody th span { display: block; font-size: 0.92rem; }
#chart tbody th code { display: block; color: var(--soft); }
#chart td { position: relative; width: 52px; min-width: 52px; border-top: 1px solid var(--rule); text-align: center; }
#chart td::before { content: ""; position: absolute; top: 0; bottom: 0; left: 50%; border-left: 1px solid var(--rule); }
#chart td.weft::after { content: ""; position: absolute; top: calc(50% - 2px); left: 0; right: 0; height: 4px; background: var(--pale); }
#chart tr.ownership td.weft::after { background: var(--thread); }
#chart td.first::after { left: 50% !important; }
#chart td.last::after { right: 50% !important; }
#chart td .knot { position: relative; z-index: 1; width: 18px; height: 18px; vertical-align: middle; }
#chart tr.supporting .knot { background: var(--sheet); border-width: 4px; }
#chart .gap { border-left: 20px solid var(--ground); }
#chart td:last-child, #chart thead th:last-child { padding-right: 0; }
#chart tbody tr:hover th { color: var(--thread); }

#detail { padding: 24px; background: var(--sheet); border-left: 6px solid var(--thread); }
#detail code { display: block; }

.filters { display: flex; flex-wrap: wrap; gap: 12px 32px; margin: 16px 0; }
.filters label { display: flex; align-items: center; gap: 10px; }
input[type="search"] { font: inherit; color: inherit; background: var(--sheet); border: 1px solid var(--soft); padding: 7px 10px; width: 220px; }
input[type="range"] { accent-color: var(--thread); }
output { min-width: 2ch; text-align: right; font-variant-numeric: tabular-nums; }
.pair { border-top: 1px solid var(--rule); }
.pair:last-child { border-bottom: 1px solid var(--rule); }
.pair summary { display: grid; grid-template-columns: 3.5ch minmax(0, 1fr) auto; gap: 18px; align-items: baseline; padding: 13px 4px; cursor: pointer; list-style: none; }
.pair summary::-webkit-details-marker { display: none; }
.pair summary:hover .names { color: var(--thread); }
.score { font-size: 1.35rem; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
.names { overflow-wrap: anywhere; }
.strong .score, .strong .verdict { color: var(--thread); }
.evidence { margin: 0 0 18px; padding: 0 4px 0 calc(3.5ch + 34px); display: grid; gap: 12px; }
.evidence code { display: block; color: var(--soft); }

#coverage { width: 100%; margin-top: 14px; }
#coverage th, #coverage td { padding: 10px 16px 10px 4px; border-bottom: 1px solid var(--rule); text-align: left; vertical-align: top; }
#coverage .unread { color: var(--alert); font-weight: 600; }
footer { margin-top: 56px; }

@media (max-width: 640px) {
  main { padding: 32px 16px 48px; }
  section { margin-top: 44px; }
  #chart .corner, #chart tbody th { width: 170px; min-width: 170px; max-width: 170px; padding: 10px; }
  .pair summary { grid-template-columns: 3.5ch minmax(0, 1fr); gap: 4px 14px; }
  .verdict { grid-column: 2; }
  .evidence { padding-left: 4px; }
}
@media print { .filters { display: none; } .scroll { overflow: visible; } }
`;

export const REPORT_SCRIPT = String.raw`
"use strict";
const DATA = JSON.parse(document.getElementById("data").textContent);
const { profiles, reports, clustering, labels } = DATA;
const $ = (id) => document.getElementById(id);

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

const linkedCount = clustering.clusters.reduce((n, c) => n + c.domains.length, 0);
const unread = profiles.filter((p) => p.status !== "ok").length;
$("headline").textContent = linkedCount
  ? profiles.length + " alan adının " + linkedCount + " tanesi " +
    (clustering.clusters.length === 1 ? "tek bir kümede" : clustering.clusters.length + " kümede") + " toplanıyor"
  : profiles.length + " alan adı arasında küme bulunamadı";
$("summary").textContent =
  new Date(DATA.generatedAt).toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short" }) +
  " tarihinde VeilTrace " + DATA.version + " ile, " + clustering.threshold + " puan eşiğiyle hazırlandı." +
  (unread ? " " + unread + " alan adının sayfası okunamadı." : "");

function buildRows() {
  const rows = new Map();
  for (const report of reports) {
    for (const ev of report.evidence) {
      for (const value of ev.sharedValues) {
        const id = ev.key + "::" + value;
        if (!rows.has(id)) {
          rows.set(id, { category: ev.category, strength: ev.strength, weight: ev.weight, value, domains: new Set() });
        }
        report.pair.forEach((d) => rows.get(id).domains.add(d));
      }
    }
  }
  return [...rows.values()].sort((a, b) =>
    a.strength.localeCompare(b.strength) || b.domains.size - a.domains.size || b.weight - a.weight);
}

function renderChart() {
  const rows = buildRows();
  const table = $("chart");
  if (!rows.length) {
    table.replaceWith(el("p", { textContent: "Hiçbir iz birden fazla alan adında görülmedi." }));
    return;
  }
  const used = new Set(rows.flatMap((r) => [...r.domains]));
  const columns = [];
  const push = (list) => list.filter((d) => used.has(d)).forEach((domain, i) =>
    columns.push({ domain, gap: i === 0 && columns.length > 0 }));
  clustering.clusters.forEach((c) => push(c.domains));
  const inCluster = new Set(clustering.clusters.flatMap((c) => c.domains));
  push([...used].filter((d) => !inCluster.has(d)).sort());

  const head = el("tr", {}, el("th", { className: "corner", scope: "col", textContent: "Ortak iz" }));
  for (const col of columns) {
    const button = el("button", { type: "button", textContent: col.domain, title: col.domain });
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => showDomain(col.domain, button));
    const th = el("th", { scope: "col", className: col.gap ? "gap" : "" }, button);
    head.append(th);
  }

  const body = el("tbody", {});
  for (const row of rows) {
    const th = el("th", { scope: "row" }, el("span", { textContent: row.category }), el("code", { textContent: row.value }));
    const tr = el("tr", { className: row.strength }, th);
    const hits = columns.map((c) => row.domains.has(c.domain));
    const first = hits.indexOf(true);
    const last = hits.lastIndexOf(true);
    columns.forEach((col, i) => {
      const td = el("td", {});
      if (col.gap) td.classList.add("gap");
      if (i >= first && i <= last) td.classList.add("weft");
      if (i === first) td.classList.add("first");
      if (i === last) td.classList.add("last");
      if (hits[i]) {
        const knot = el("i", { className: "knot " + row.strength });
        knot.setAttribute("role", "img");
        knot.setAttribute("aria-label", "var");
        td.append(knot);
      }
      tr.append(td);
    });
    body.append(tr);
  }
  table.append(el("thead", {}, head), body);
}

const layerNames = {
  dnsVerifications: "Sahiplik doğrulama token'ları", telemetryIds: "Analitik ve SaaS kimlikleri",
  dmarcTargets: "DMARC rapor adresleri", reportingEndpoints: "HTTP raporlama uçları",
  waybackDeletedTraces: "Arşivde kalan silinmiş izler", bundleGhostConstants: "JS paketindeki adresler",
  securityTxtSignals: "security.txt kayıtları", tlsSanDomains: "Sertifikadaki diğer adlar",
  cspCustomDomains: "CSP'de izin verilen adresler", faviconHashes: "Favicon özeti",
  spfIncludes: "SPF kayıtları", customHeaderSignature: "Özel başlıklar", redirectTargets: "Yönlendirme hedefi",
  siteIdentity: "Sayfadaki işletici bilgisi", infraHosts: "Ad ve posta sunucuları"
};

function showDomain(domain, button) {
  const box = $("detail");
  const wasOpen = button.getAttribute("aria-pressed") === "true";
  document.querySelectorAll("#chart thead button").forEach((b) => b.setAttribute("aria-pressed", "false"));
  box.hidden = wasOpen;
  if (wasOpen) return;
  button.setAttribute("aria-pressed", "true");
  const profile = profiles.find((p) => p.domain === domain);
  box.replaceChildren(el("h2", { textContent: domain }), el("p", { className: "note", textContent: "Bu alan adında bulunan bütün izler, ortak olmayanlar dahil." }));
  for (const [key, values] of Object.entries(profile.signals)) {
    if (!values.length) continue;
    box.append(el("h3", { textContent: layerNames[key] || key }), ...values.map((v) => el("code", { textContent: v })));
  }
}

function renderPairs() {
  const min = Number($("min").value);
  const query = $("search").value.trim().toLowerCase();
  $("min-label").textContent = min;
  const visible = reports.filter((r) => r.score >= min && (!query || r.pair.some((d) => d.includes(query))));
  const limit = 200;
  $("pairs").replaceChildren(...visible.slice(0, limit).map((r) => {
    const summary = el("summary", {},
      el("span", { className: "score", textContent: r.score }),
      el("span", { className: "names", textContent: r.pair[0] + " ile " + r.pair[1] }),
      el("span", { className: "verdict", textContent: labels.verdict[r.verdict] }));
    const evidence = el("div", { className: "evidence" }, ...r.evidence.map((ev) =>
      el("div", {}, "+" + ev.effectiveWeight + " " + ev.category + (ev.strength === "supporting" ? " (destekleyici)" : ""),
        ...ev.sharedValues.map((v) => el("code", { textContent: v })))));
    if (r.capped) evidence.append(el("p", { className: "note", textContent: "Yalnızca destekleyici iz bulunduğu için puan eşiğin altında tutuldu." }));
    return el("details", { className: "pair" + (r.verdict === "YUKSEK_ESLESME" ? " strong" : "") }, summary, evidence);
  }));
  const silent = DATA.pairCount - reports.length;
  const notes = [];
  if (!visible.length) notes.push(reports.length ? "Bu filtreye uyan çift yok." : "Ortak iz taşıyan çift yok.");
  if (visible.length > limit) notes.push("İlk " + limit + " çift gösteriliyor; daraltmak için arayın.");
  if (silent) notes.push(silent + " çiftte hiç ortak iz yok.");
  $("pairs-note").textContent = notes.join(" ");
}

function renderCoverage() {
  const body = el("tbody", {}, ...profiles.map((p) => {
    const count = Object.values(p.signals).reduce((n, v) => n + v.length, 0);
    const notes = [p.status === "redirected" ? p.fetchedUrl : "", p.error || "",
      p.archivedAt ? "Arşiv kopyası: " + p.archivedAt.slice(0, 4) + "-" + p.archivedAt.slice(4, 6) + "-" + p.archivedAt.slice(6, 8) : "", ...p.warnings].filter(Boolean);
    return el("tr", {},
      el("td", { textContent: p.domain }),
      el("td", { className: p.status === "ok" ? "" : "unread", textContent: labels.status[p.status] }),
      el("td", { textContent: count }),
      el("td", { textContent: notes.join("; ") }));
  }));
  const heads = ["Alan adı", "Sayfa", "Bulunan iz", "Not"].map((t) => el("th", { scope: "col", textContent: t }));
  $("coverage").append(el("thead", {}, el("tr", {}, ...heads)), body);
}

$("min").addEventListener("input", renderPairs);
$("search").addEventListener("input", renderPairs);
renderChart();
renderPairs();
renderCoverage();
const firstPair = document.querySelector(".pair");
if (firstPair) firstPair.open = true;
`;
