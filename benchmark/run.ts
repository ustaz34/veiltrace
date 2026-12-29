/**
 * Scans sites whose owners are publicly known and counts right, wrong and
 * missed links. Needs network access: npm run benchmark
 */
import { readFile, writeFile } from "node:fs/promises";
import {
  analyzeDomains,
  buildClusters,
  compareCorpus,
  comparePair,
  DEFAULT_CLUSTER_THRESHOLD,
  type DomainDna,
  type DomainSignals,
  type PairReport,
} from "../src/index.js";

const groups = JSON.parse(
  await readFile(new URL("groups.json", import.meta.url), "utf8")
) as Record<string, Record<string, string[]>>;
// The rules were adjusted after looking at "large" and "small"; only "holdout" is a fair test.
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

// How often do unrelated Cloudflare accounts get the same name server pair?
const cloudflare = all.filter((r) =>
  r.pair.every((d) =>
    profiles.find((p) => p.domain === d)?.signals.infraHosts.some((v) => v.startsWith("nspair:"))
  )
);
const samePair = (r: PairReport) =>
  r.evidence.some((e) => e.sharedValues.some((v) => v.startsWith("nspair:")));
for (const [name, list] of [
  ["same owner", cloudflare.filter(sameOwner)],
  ["unrelated", cloudflare.filter((r) => !sameOwner(r))],
] as const) {
  console.log(`cloudflare pairs, ${name}: ${list.filter(samePair).length} of ${list.length} share name servers`);
}

// How much an operator must clean up before the link disappears: remove the
// strongest shared layer from every related pair, again and again.
const byDomain = new Map(profiles.map((p) => [p.domain, p]));
const without = (p: DomainDna, layers: Array<keyof DomainSignals>): DomainDna => ({
  ...p,
  signals: { ...p.signals, ...Object.fromEntries(layers.map((l) => [l, []])) },
});
const related = all.filter((r) => sameOwner(r) && r.score >= DEFAULT_CLUSTER_THRESHOLD);
console.log("\n=== links left after the strongest layers are cleaned");
for (const set of [...Object.keys(groups), "all"]) {
  const pairs = related.filter((r) => set === "all" || setOf.get(r.pair[0]) === set);
  const left = [0, 1, 2, 3].map((depth) =>
    pairs.filter((r) => {
      const layers = [...r.evidence]
        .sort((a, b) => b.effectiveWeight - a.effectiveWeight)
        .slice(0, depth)
        .map((e) => e.key);
      const [a, b] = r.pair.map((d) => without(byDomain.get(d)!, layers));
      return comparePair(a, b).score >= DEFAULT_CLUSTER_THRESHOLD;
    }).length
  );
  console.log(`${set}: ${left.join(" -> ")}`);
}

console.log("\n=== sites");
for (const p of profiles) {
  if (p.signals.siteIdentity.length) console.log(`  id ${p.domain}: ${p.signals.siteIdentity.slice(0, 8).join(", ")}`);
  const counts = Object.entries(p.signals).filter(([, v]) => v.length).map(([k, v]) => `${k}:${v.length}`);
  console.log(`  ${p.domain} ${p.status} ${p.httpStatus ?? ""} ${p.error ?? ""} ${p.warnings.join("; ")} | ${counts.join(" ")}`);
}
await writeFile("benchmark-result.json", JSON.stringify(profiles, null, 2));
