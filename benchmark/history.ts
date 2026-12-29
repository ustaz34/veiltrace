/**
 * Checks the Wayback Machine lookup on a few public sites, one at a time.
 * Pass domains to check others: npm run benchmark:history -- example.com
 */
import { analyzeDomains } from "../src/index.js";

const chosen = process.argv.slice(2);
const domains = chosen.length
  ? chosen
  : ["variety.com", "theverge.com", "vox.com", "mashable.com", "ntv.com.tr", "hurriyet.com.tr", "techradar.com", "docker.com"];

const profiles = await analyzeDomains(domains, {
  includeHistory: true,
  timeoutMs: 20_000,
  concurrency: 1,
});
console.log("=== history");
for (const p of profiles) {
  console.log(`${p.domain} ${p.status} copy=${p.archivedAt ?? "-"} live=[${p.signals.telemetryIds.join(", ")}]`);
  console.log(`  gone=[${p.signals.waybackDeletedTraces.join(", ")}] ${p.warnings.join("; ")}`);
}
console.log(`read ${profiles.filter((p) => p.archivedAt).length} of ${profiles.length}`);
