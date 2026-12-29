export const APP_CSS = `
:root {
  --ground: #eef0f8; --sheet: #ffffff; --ink: #1d1a3a; --soft: #5a5880;
  --rule: #d3d6e8; --thread: #3a3dbd; --pale: #a3a7d9; --alert: #96600a; --on: #ffffff;
}
@media (prefers-color-scheme: dark) {
  :root {
    --ground: #17152c; --sheet: #211e3d; --ink: #eceafb; --soft: #aeabd0;
    --rule: #3a3660; --thread: #9c9fff; --pale: #625f9c; --alert: #f0b54a; --on: #17152c;
  }
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; min-height: 100vh; background: var(--ground); color: var(--ink); font: 1rem/1.5 Seravek, "Gill Sans Nova", Ubuntu, Calibri, "Segoe UI", "DejaVu Sans", sans-serif; }
main { max-width: 560px; margin: 0 auto; padding: 26px 26px 34px; }
header { display: flex; align-items: center; gap: 12px; margin-bottom: 22px; }
header svg { width: 38px; height: 38px; flex: none; }
.warp { stroke: var(--pale); stroke-width: 4; }
.weft { stroke: var(--thread); stroke-width: 8; }
.dot { fill: var(--thread); }
h1 { margin: 0; font-size: 1.5rem; line-height: 1.2; font-weight: 600; letter-spacing: -0.015em; text-wrap: balance; }
h2 { margin: 0 0 6px; font-size: 1.5rem; line-height: 1.2; font-weight: 600; letter-spacing: -0.015em; text-wrap: balance; }
p { margin: 0; }
.soft { color: var(--soft); }
label.field { display: block; font-weight: 600; margin-bottom: 6px; }
textarea { display: block; width: 100%; height: 190px; resize: vertical; padding: 12px 14px; font: 1.05rem/1.6 inherit; font-family: inherit; color: inherit; background: var(--sheet); border: 1px solid var(--soft); border-radius: 4px; }
textarea::placeholder { color: var(--soft); opacity: 0.75; }
.count { margin: 6px 0 18px; min-height: 1.5em; }
.check { display: flex; gap: 10px; align-items: flex-start; margin-bottom: 22px; cursor: pointer; }
.check input { width: 18px; height: 18px; margin: 3px 0 0; accent-color: var(--thread); flex: none; }
.check small { display: block; font-size: 0.9rem; color: var(--soft); }
button, a.button { display: inline-block; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; border-radius: 4px; padding: 11px 18px; border: 1px solid var(--thread); color: var(--thread); background: transparent; }
button.main { width: 100%; font-size: 1.1rem; padding: 13px; background: var(--thread); color: var(--on); }
button:disabled { opacity: 0.45; cursor: default; }
:focus-visible { outline: 3px solid var(--thread); outline-offset: 2px; }
.error { margin: 0 0 14px; padding: 10px 14px; background: var(--sheet); border-left: 5px solid var(--alert); overflow-wrap: anywhere; }
.privacy { margin-top: 14px; font-size: 0.9rem; }

#sites { list-style: none; margin: 16px 0 0; padding: 0; }
#sites li { position: relative; display: flex; justify-content: space-between; gap: 14px; padding: 8px 0 8px 30px; }
#sites li::before { content: ""; position: absolute; left: 7px; top: 0; bottom: 0; border-left: 2px solid var(--pale); }
#sites li::after { content: ""; position: absolute; left: 1px; top: 13px; width: 14px; height: 14px; border-radius: 50%; background: var(--ground); border: 3px solid var(--pale); }
#sites li.done::after { background: var(--thread); border-color: var(--thread); }
#sites li.failed::after { background: var(--alert); border-color: var(--alert); }
#sites span:first-child { overflow-wrap: anywhere; }
#sites span:last-child { color: var(--soft); flex: none; }

.pair { background: var(--sheet); margin-top: 12px; border-radius: 4px; }
.pair summary { list-style: none; cursor: pointer; padding: 14px 16px; border-radius: 4px; }
.pair summary::-webkit-details-marker { display: none; }
.tie { display: grid; grid-template-columns: minmax(0, 1fr) 96px minmax(0, 1fr); align-items: center; gap: 10px; }
.tie b { font-weight: 600; overflow-wrap: anywhere; }
.tie b:last-child { text-align: right; }
.line { position: relative; height: 34px; display: grid; place-items: center; }
.line::before { content: ""; position: absolute; left: 0; right: 0; top: 15px; border-top: 3px dashed var(--pale); }
.linked .line::before { border-top-style: solid; }
.strong .line::before { border-top: 5px solid var(--thread); top: 14px; }
.line em { position: relative; font-style: normal; font-weight: 600; font-size: 1.15rem; padding: 0 8px; background: var(--sheet); font-variant-numeric: tabular-nums; }
.verdict { text-align: center; color: var(--soft); }
.strong .verdict { color: var(--thread); font-weight: 600; }
.evidence { padding: 2px 16px 16px; display: grid; gap: 10px; }
code { display: block; font: 0.84rem/1.45 ui-monospace, "Cascadia Code", Consolas, monospace; color: var(--soft); overflow-wrap: anywhere; }
.notes { margin-top: 18px; display: grid; gap: 10px; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
`;

export const APP_SCRIPT = String.raw`
"use strict";
const $ = (id) => document.getElementById(id);
const base = location.pathname;
new EventSource(base + "alive");

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function show(id) {
  for (const view of ["form", "working", "result"]) $(view).hidden = view !== id;
  scrollTo(0, 0);
}

function countSites() {
  const names = $("list").value.split(/[\s,;]+/).filter(Boolean)
    .map((s) => s.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[\/?#].*$/, ""));
  return new Set(names).size;
}

function updateCount() {
  const n = countSites();
  $("count").textContent = n === 0 ? "" : n === 1 ? "1 site yazdınız, en az bir tane daha ekleyin." : n + " site karşılaştırılacak.";
  $("start").disabled = n < 2;
}

function fail(message) {
  $("error").textContent = message;
  $("error").hidden = false;
  show("form");
  $("list").focus();
}

const rows = new Map();
function onEvent(event) {
  if (event.type === "error") return fail(event.message);
  if (event.type === "start") {
    rows.clear();
    $("sites").replaceChildren(...event.domains.map((domain) => {
      const row = el("li", {}, el("span", { textContent: domain }), el("span", { textContent: "bekliyor" }));
      rows.set(domain, row);
      return row;
    }));
    $("progress").textContent = "0 / " + event.domains.length;
  }
  if (event.type === "progress") {
    const row = rows.get(event.domain);
    row.className = event.ok ? "done" : "failed";
    row.lastChild.textContent = event.label;
    $("progress").textContent = event.done + " / " + event.total;
  }
  if (event.type === "result") renderResult(event);
}

function renderResult(r) {
  const linked = r.clusters.reduce((n, c) => n + c.length, 0);
  $("headline").textContent =
    linked === 0 ? "Bağ bulunamadı"
    : r.clusters.length === 1 ? linked + " site birbirine bağlı görünüyor"
    : linked + " site " + r.clusters.length + " ayrı grupta toplanıyor";
  $("sub").textContent = linked === 0
    ? "Bu, sitelerin ayrı kişilere ait olduğu anlamına gelmez. İşletici izlerini ayırmış olabilir."
    : "Hangi izlerin ortak olduğunu görmek için bir satıra tıklayın.";

  $("pairs").replaceChildren(...r.pairs.map((p, i) => {
    const box = el("details", { className: "pair" + (p.linked ? " linked" : "") + (p.strong ? " strong" : ""), open: i === 0 },
      el("summary", {},
        el("div", { className: "tie" }, el("b", { textContent: p.pair[0] }),
          el("span", { className: "line" }, el("em", { textContent: p.score })), el("b", { textContent: p.pair[1] })),
        el("div", { className: "verdict", textContent: p.label })),
      el("div", { className: "evidence" }, ...p.evidence.map((e) =>
        el("div", {}, e.category + (e.supporting ? " (destekleyici)" : ""),
          ...e.values.map((v) => el("code", { textContent: v })),
          ...(e.more ? [el("code", { textContent: "ve " + e.more + " tane daha" })] : [])))));
    return box;
  }));

  const notes = [];
  const silent = r.pairCount - r.sharedCount;
  if (r.sharedCount > r.pairs.length) notes.push("En yüksek puanlı " + r.pairs.length + " çift gösteriliyor. Kalanı ayrıntılı raporda.");
  if (silent && r.pairs.length) notes.push(silent + " çiftte hiç ortak iz yok.");
  if (r.unread.length) notes.push("Sayfası okunamayan siteler: " + r.unread.join(", ") + ". Bunlar için sonuç eksik olabilir.");
  if (r.scriptRendered.length) notes.push("İçeriği sonradan yüklenen siteler: " + r.scriptRendered.join(", ") + ". Sayfada yazanlar okunamadı, siteyi açıp altındaki yazıya kendiniz de bakın.");
  if (r.history.length) notes.push("Eski hallerine bakılamayanlar. " + r.history.join("; ") + ".");
  if (linked) notes.push("Puan olasılık değildir. Ortak iz aynı ajans veya eski bir sahip anlamına da gelebilir.");
  $("notes").replaceChildren(...notes.map((n) => el("p", { className: "soft", textContent: n })));
  show("result");
}

async function scan() {
  $("error").hidden = true;
  $("sites").replaceChildren();
  $("progress").textContent = "";
  $("slow").hidden = !$("history").checked;
  show("working");
  let finished = false;
  try {
    const res = await fetch(base + "scan", {
      method: "POST",
      body: JSON.stringify({ sites: $("list").value.replace(/[\s,;]+/g, "\n"), history: $("history").checked }),
    });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        finished = event.type === "result" || event.type === "error";
        onEvent(event);
      }
    }
    if (!finished) fail("Tarama yarıda kesildi. Yeniden deneyin.");
  } catch {
    fail("Program kapanmış görünüyor. VeilTrace'i yeniden açın.");
  }
}

$("report").href = base + "report";
$("save").href = base + "report";
$("list").addEventListener("input", updateCount);
$("list").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !$("start").disabled) scan();
});
$("start").addEventListener("click", scan);
$("again").addEventListener("click", () => { show("form"); $("list").focus(); });
updateCount();
$("list").focus();
`;

export const APP_HTML = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>VeilTrace</title>
<style>${APP_CSS}</style>
</head>
<body>
<main>
  <section id="form">
    <header>
      <svg viewBox="0 0 120 120" aria-hidden="true"><path class="warp" d="M15 6v108M45 6v108M75 6v108M105 6v108"/><path class="weft" d="M15 38h60M45 82h60"/><g class="dot"><circle cx="15" cy="38" r="12"/><circle cx="75" cy="38" r="12"/><circle cx="45" cy="82" r="12"/><circle cx="105" cy="82" r="12"/></g></svg>
      <h1>Bu siteler aynı elden mi çıkmış?</h1>
    </header>
    <p class="error" id="error" role="alert" hidden></p>
    <label class="field" for="list">Siteler, her satıra bir tane</label>
    <textarea id="list" spellcheck="false" autocapitalize="off" placeholder="magaza-bir.com&#10;magaza-iki.com"></textarea>
    <p class="count soft" id="count" aria-live="polite"></p>
    <label class="check"><input type="checkbox" id="history"><span>Eski hallerine de bak<small>Bir yıl önce olup sonradan silinen izleri arar. Daha uzun sürer.</small></span></label>
    <button class="main" id="start" type="button">Karşılaştır</button>
    <p class="privacy soft">Tarama bu bilgisayardan yapılır. Baktığınız siteler IP adresinizi görebilir.</p>
  </section>

  <section id="working" aria-live="polite" hidden>
    <h2>Siteler okunuyor</h2>
    <p class="soft"><span id="progress"></span></p>
    <p class="soft" id="slow" hidden>Eski kopyalar tek tek isteniyor, site başına yaklaşık 10 saniye sürebilir.</p>
    <ul id="sites"></ul>
  </section>

  <section id="result" hidden>
    <h2 id="headline"></h2>
    <p class="soft" id="sub"></p>
    <div id="pairs"></div>
    <div class="notes" id="notes"></div>
    <div class="actions">
      <button id="again" type="button">Listeye dön</button>
      <a class="button" id="report" target="_blank" rel="noopener">Ayrıntılı raporu aç</a>
      <a class="button" id="save" download="veiltrace-rapor.html">Raporu kaydet</a>
    </div>
  </section>
</main>
<script>${APP_SCRIPT}</script>
</body>
</html>
`;
