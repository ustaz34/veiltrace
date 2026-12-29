/**
 * Scans sites whose owners are publicly known and counts right, wrong and
 * missed links. Needs network access: npm run benchmark [-- --history]
 * Archive lookups are best effort: web.archive.org limits shared addresses.
 */
import { readFile, writeFile } from "node:fs/promises";
import {
  analyzeDomains,
  buildClusters,
  compareCorpus,
  DEFAULT_CLUSTER_THRESHOLD,
  type PairReport,
} from "../src/index.js";

const groups = JSON.parse(
  await readFile(new URL("groups.json", import.meta.url), "utf8")
) as Record<string, Record<string, string[]>>;
// The rules were adjusted after looking at "tuning"; only "holdout" is a fair test.
const owner = new Map<string, string>();
const setOf = new Map<string, string>();
for (const [set, owners] of Object.entries(groups)) {
  for (const [name, domains] of Object.entries(owners)) {
    for (const domain of domains) {
      owner.set(domain, name);
      setOf.set(domain, set);
    }
  }
}

const profiles = await analyzeDomains([...owner.keys()], {
  includeHistory: process.argv.includes("--history"),
  timeoutMs: 20_000,
});
const status = new Map(profiles.map((p) => [p.domain, p.status]));
const sameOwner = (r: PairReport) => owner.get(r.pair[0]) === owner.get(r.pair[1]);
const describe = (r: PairReport) =>
  `  ${String(r.score).padStart(3)} ${r.pair.join(" <-> ")} | ` +
  r.evidence.map((e) => `${e.key}=${e.sharedValues.slice(0, 4).join(",").slice(0, 160)}`).join(" | ");

const all = compareCorpus(profiles);
for (const set of [...Object.keys(groups), "across sets"]) {
  const reports = all.filter((r) => {
    const [x, y] = r.pair.map((d) => setOf.get(d));
    return x === y ? x === set : set === "across sets";
  });
  const linked = reports.filter((r) => r.score >= DEFAULT_CLUSTER_THRESHOLD);
  const wrong = linked.filter((r) => !sameOwner(r));
  const right = linked.length - wrong.length;
  const missed = reports.filter((r) => sameOwner(r) && !linked.includes(r));
  const ratio = (n: number, of: number) => (of ? (n / of).toFixed(2) : "-");

  console.log(`\n=== ${set}: ${reports.length} pairs`);
  console.log(`right ${right}, wrong ${wrong.length}, missed ${missed.length}`);
  console.log(`precision ${ratio(right, linked.length)}, recall ${ratio(right, right + missed.length)}`);
  console.log("wrong:\n" + wrong.map(describe).join("\n"));
  console.log("missed:\n" + missed.map((r) => `${describe(r)} [${r.pair.map((d) => status.get(d)).join(", ")}]`).join("\n"));
}
console.log("\nclusters:\n" + buildClusters(profiles, all).clusters.map((c) => `  ${c.domains.join(", ")}`).join("\n"));
console.log("\nhistory links:\n" + all.filter((r) => r.evidence.some((e) => e.key === "waybackDeletedTraces")).map(describe).join("\n"));

console.log("\n=== sites");
for (const p of profiles) {
  const counts = Object.entries(p.signals).filter(([, v]) => v.length).map(([k, v]) => `${k}:${v.length}`);
  console.log(`  ${p.domain} ${p.status} ${p.httpStatus ?? ""} ${p.error ?? ""} ${p.warnings.join("; ")} | ${counts.join(" ")}`);
}
await writeFile("benchmark-result.json", JSON.stringify(profiles, null, 2));
