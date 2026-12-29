import { DEFAULT_CLUSTER_THRESHOLD } from "./constants.js";
import type {
  ClusteringResult,
  DomainCluster,
  DomainDna,
  PairReport,
} from "./types.js";

/**
 * Groups domains into connected network clusters where pairwise score >= threshold.
 */
export function buildClusters(
  profiles: DomainDna[],
  reports: PairReport[],
  threshold = DEFAULT_CLUSTER_THRESHOLD
): ClusteringResult {
  const adj = new Map<string, Set<string>>();
  for (const p of profiles) {
    adj.set(p.domain, new Set());
  }

  const strongEdges = reports.filter((r) => r.score >= threshold);
  for (const edge of strongEdges) {
    const [a, b] = edge.pair;
    adj.get(a)?.add(b);
    adj.get(b)?.add(a);
  }

  const visited = new Set<string>();
  const clusters: DomainCluster[] = [];
  const isolatedDomains: string[] = [];
  const inconclusiveDomains: string[] = [];

  for (const p of profiles) {
    const start = p.domain;
    if (visited.has(start)) continue;

    const component: string[] = [];
    const queue: string[] = [start];
    visited.add(start);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      component.push(curr);
      for (const next of adj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    if (component.length < 2) {
      (p.status === "ok" ? isolatedDomains : inconclusiveDomains).push(start);
      continue;
    }

    component.sort();
    const memberSet = new Set(component);
    const internalEdges = strongEdges.filter(
      (e) => memberSet.has(e.pair[0]) && memberSet.has(e.pair[1])
    );

    const avgScore =
      internalEdges.length > 0
        ? Math.round(
            internalEdges.reduce((sum, e) => sum + e.score, 0) /
              internalEdges.length
          )
        : 0;
    const maxScore =
      internalEdges.length > 0
        ? Math.max(...internalEdges.map((e) => e.score))
        : 0;

    const signalCounts = new Map<string, number>();
    const ownership = new Set<string>();
    for (const edge of internalEdges) {
      for (const ev of edge.evidence) {
        for (const val of ev.sharedValues) {
          signalCounts.set(val, (signalCounts.get(val) ?? 0) + 1);
          if (ev.strength === "ownership") ownership.add(val);
        }
      }
    }

    const topSignals = [...signalCounts.entries()]
      .sort(
        (a, b) =>
          Number(ownership.has(b[0])) - Number(ownership.has(a[0])) ||
          b[1] - a[1] ||
          a[0].localeCompare(b[0])
      )
      .slice(0, 5)
      .map(([sig]) => sig);

    clusters.push({
      id: clusters.length + 1,
      domains: component,
      avgScore,
      maxScore,
      topSignals,
    });
  }

  clusters.sort(
    (a, b) => b.domains.length - a.domains.length || b.avgScore - a.avgScore
  );
  clusters.forEach((c, idx) => {
    c.id = idx + 1;
  });

  return {
    threshold,
    clusters,
    isolatedDomains: isolatedDomains.sort(),
    inconclusiveDomains: inconclusiveDomains.sort(),
  };
}
