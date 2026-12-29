import { createHash } from "node:crypto";
import { VERSION } from "../constants.js";
import { STATUS_LABELS, VERDICT_LABELS } from "../labels.js";
import type { ClusteringResult, DomainDna, PairReport } from "../types.js";
import { REPORT_CSS, REPORT_SCRIPT } from "./assets.js";

/** Every string below may come from a scanned site, so "<" never reaches the HTML parser. */
function embedJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function cspHash(source: string): string {
  return `'sha256-${createHash("sha256").update(source).digest("base64")}'`;
}

/**
 * Builds a single-file report that works offline. Scanned values are rendered
 * with textContent only, and the policy allows nothing but the report's own
 * script and style.
 */
export function generateHtmlReport(
  profiles: DomainDna[],
  reports: PairReport[],
  clustering: ClusteringResult,
  title = "VeilTrace raporu"
): string {
  const data = embedJson({
    generatedAt: new Date().toISOString(),
    version: VERSION,
    labels: { verdict: VERDICT_LABELS, status: STATUS_LABELS },
    profiles,
    // Most pairs in a long list share nothing; only their number is needed.
    reports: reports.filter((r) => r.evidence.length > 0),
    pairCount: reports.length,
    clustering,
  });
  const policy = `default-src 'none'; script-src ${cspHash(REPORT_SCRIPT)}; style-src ${cspHash(REPORT_CSS)}; base-uri 'none'; form-action 'none'`;

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(title)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<main>
  <header>
    <h1 id="headline"></h1>
    <p id="summary"></p>
  </header>

  <section aria-labelledby="chart-title">
    <h2 id="chart-title">İz çizelgesi</h2>
    <p class="note">Her sütun bir alan adı, her satır en az iki alan adında bulunan bir iz. Ayrıntı için alan adına tıklayın.</p>
    <ul class="legend">
      <li><i class="knot ownership"></i> Sahiplik izi: tek bir işleticiye işaret eder</li>
      <li><i class="knot supporting"></i> Destekleyici iz: tek başına bağ kurmaz</li>
    </ul>
    <div class="scroll" tabindex="0" role="region" aria-labelledby="chart-title"><table id="chart"></table></div>
  </section>

  <section id="detail" aria-live="polite" hidden></section>

  <section aria-labelledby="pairs-title">
    <h2 id="pairs-title">Bağlı çiftler</h2>
    <div class="filters">
      <label>Alan adı ara <input id="search" type="search" autocomplete="off"></label>
      <label>En düşük puan <output id="min-label" for="min">0</output><input id="min" type="range" min="0" max="100" step="5" value="0"></label>
    </div>
    <div id="pairs"></div>
    <p class="note" id="pairs-note"></p>
  </section>

  <section aria-labelledby="coverage-title">
    <h2 id="coverage-title">Taranan alan adları</h2>
    <div class="scroll"><table id="coverage"></table></div>
  </section>

  <footer>
    <p>Puan bir olasılık değildir. Ortak iz, aynı sahip kadar aynı ajans, aynı şablon veya aynı altyapı anlamına da gelebilir. Sonucu başka kaynakla doğrulamadan kimseyi suçlamak için kullanmayın.</p>
  </footer>
</main>
<script type="application/json" id="data">${data}</script>
<script>${REPORT_SCRIPT}</script>
</body>
</html>
`;
}
