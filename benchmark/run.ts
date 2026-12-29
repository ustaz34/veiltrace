/**
 * Scans sites whose owners are publicly known and counts right, wrong and
 * missed links. Needs network access: npm run benchmark [-- --history]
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
) as Record<string, string[]>;
const owner = new Map(
  Object.entries(groups).flatMap(([name, list]) => list.map((d) => [d, name] as const))
);

const profiles = await analyzeDomains([...owner.keys()], {
  includeHistory: process.argv.includes("--history"),
  timeoutMs: 20_000,
});
const status = new Map(profiles.map((p) => [p.domain, p.status]));
const sameOwner = (r: PairReport) => owner.get(r.pair[0]) === owner.get(r.pair[1]);
const describe = (r: PairReport) =>
  `  ${String(r.score).padStart(3)} ${r.pair.join(" <-> ")} | ` +
  r.evidence.map((e) => `${e.key}=${e.sharedValues.slice(0, 4).join(",").slice(0, 160)}`).join(" | ");

for (const useIdf of [false, true]) {
  const reports = compareCorpus(profiles, { useIdf });
  const linked = reports.filter((r) => r.score >= DEFAULT_CLUSTER_THRESHOLD);
  const right = linked.filter(sameOwner);
  const wrong = linked.filter((r) => !sameOwner(r));
  const related = reports.filter(sameOwner);
  const missed = related.filter((r) => r.score < DEFAULT_CLUSTER_THRESHOLD);

  console.log(`\n=== IDF ${useIdf ? "on" : "off"}`);
  console.log(`right ${right.length}, wrong ${wrong.length}, missed ${missed.length}`);
  console.log(`precision ${(right.length / (linked.length || 1)).toFixed(2)}, recall ${(right.length / related.length).toFixed(2)}`);
  if (useIdf) continue;
  console.log("wrong:\n" + wrong.map(describe).join("\n"));
  console.log("right:\n" + right.map(describe).join("\n"));
  console.log("missed:\n" + missed.map((r) => `${describe(r)} [${r.pair.map((d) => status.get(d)).join(", ")}]`).join("\n"));
  console.log("unrelated pairs with supporting traces:\n" + reports.filter((r) => !sameOwner(r) && r.evidence.length > 0 && r.score < DEFAULT_CLUSTER_THRESHOLD).slice(0, 40).map(describe).join("\n"));
  console.log("clusters:\n" + buildClusters(profiles, reports).clusters.map((c) => `  ${c.domains.join(", ")}`).join("\n"));
}

console.log("\n=== sites");
for (const p of profiles) {
  const counts = Object.entries(p.signals).filter(([, v]) => v.length).map(([k, v]) => `${k}:${v.length}`);
  console.log(`  ${p.domain} ${p.status} ${p.httpStatus ?? ""} ${p.error ?? ""} ${p.warnings.join("; ")} | ${counts.join(" ")}`);
}
await writeFile("benchmark-result.json", JSON.stringify(profiles, null, 2));
