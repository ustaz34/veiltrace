import {
  CERTIFICATE_TOKEN,
  HIGH_SCORE,
  DEFAULT_CLUSTER_THRESHOLD,
  SIGNAL_RULES,
  SUPPORTING_ONLY_CAP,
} from "./constants.js";
import type {
  AttributionMatch,
  AttributionVerdict,
  DomainDna,
  DomainSignals,
  EvidenceStrength,
  PairReport,
  ScoreOptions,
} from "./types.js";
import {
  intersect,
  isSameOrSubdomain,
  registrableDomain,
  uniqueSorted,
} from "./utils.js";

const OWNERSHIP_LAYERS = new Set<keyof DomainSignals>([
  "dnsVerifications",
  "telemetryIds",
  "dmarcTargets",
  "reportingEndpoints",
  "securityTxtSignals",
  "tlsSanDomains",
]);

const NON_PUBLIC_LABELS =
  /^(?:staging|stage|stg|dev|development|test|uat|qa|preprod|internal|intranet|ops|admin|backoffice)$/;

/**
 * Tells values that identify one operator (an account ID, a storage bucket, a
 * staging host) from values that thousands of unrelated sites may share (a
 * favicon, a header, a public API that is missing from the generic list).
 */
export function evidenceStrength(
  layer: keyof DomainSignals,
  value: string
): EvidenceStrength {
  if (layer === "dnsVerifications" && CERTIFICATE_TOKEN.test(value)) {
    return "supporting";
  }
  if (layer === "infraHosts") {
    return value.startsWith("nspair:") ? "ownership" : "supporting";
  }
  if (OWNERSHIP_LAYERS.has(layer)) return "ownership";
  if (layer === "redirectTargets") {
    return value.includes("->") ? "ownership" : "supporting";
  }
  if (layer === "siteIdentity") {
    if (value.includes("->")) return "ownership";
    // Two sites can share a maker without sharing an owner.
    if (value.startsWith("credit:")) return "supporting";
    // One-word names ("acme") are too common to identify an owner.
    return /^holder:\S+$/.test(value) ? "supporting" : "ownership";
  }
  if (layer !== "bundleGhostConstants" && layer !== "waybackDeletedTraces") {
    return "supporting";
  }

  const [kind, rest = ""] = value.replace(/^wayback:/, "").split(/:(.*)/s);
  if (kind === "sourcemap_host") return "supporting";
  if (kind !== "api_host") return "ownership";
  const labels = rest.split(".").slice(0, -1).join("-").split("-");
  return labels.some((label) => NON_PUBLIC_LABELS.test(label))
    ? "ownership"
    : "supporting";
}

/** Down-weights supporting values that are common in the scanned list. */
export function buildIdfTable(profiles: DomainDna[]): Map<string, number> {
  const n = profiles.length;
  const df = new Map<string, number>();

  for (const profile of profiles) {
    for (const rule of SIGNAL_RULES) {
      for (const val of new Set(profile.signals[rule.key])) {
        const token = `${rule.key}::${val}`;
        df.set(token, (df.get(token) ?? 0) + 1);
      }
    }
  }

  const idf = new Map<string, number>();
  for (const [token, freq] of df) {
    const raw =
      n <= 2 ? 1 : Math.log((n + 1) / (freq + 1)) / Math.log((n + 1) / 3);
    idf.set(token, Number(Math.max(0.25, Math.min(1, raw)).toFixed(3)));
  }
  return idf;
}

export function classifyVerdict(score: number): AttributionVerdict {
  if (score >= HIGH_SCORE) return "YUKSEK_ESLESME";
  if (score >= DEFAULT_CLUSTER_THRESHOLD) return "ORTA_SUPHE";
  return "DUSUK_BAGIMSIZ";
}

/** A trace one site deleted counts when the other still carries it, or deleted it too. */
function sharedHistory(a: DomainDna, b: DomainDna): string[] {
  const strip = (v: string) => v.replace(/^wayback:/, "");
  const live = (p: DomainDna) => [
    ...p.signals.telemetryIds,
    ...p.signals.bundleGhostConstants,
  ];
  const deletedA = a.signals.waybackDeletedTraces.map(strip);
  const deletedB = b.signals.waybackDeletedTraces.map(strip);
  return uniqueSorted([
    ...intersect(deletedA, [...deletedB, ...live(b)]),
    ...intersect(deletedB, live(a)),
  ]).map((v) => `wayback:${v}`);
}

function hostsOf(profile: DomainDna, layer: keyof DomainSignals): string[] {
  return profile.signals[layer].map((v) => v.slice(v.indexOf(":") + 1));
}

/** Values both sites list, plus the case where one site names the other directly. */
function sharedOrDirect(
  a: DomainDna,
  b: DomainDna,
  layer: "tlsSanDomains" | "redirectTargets",
  arrow: string
): string[] {
  const direct = (from: DomainDna, to: DomainDna) =>
    hostsOf(from, layer).some((host) => isSameOrSubdomain(host, to.domain));

  const shared = intersect(a.signals[layer], b.signals[layer]);
  if (direct(a, b)) shared.push(`${a.domain} ${arrow} ${b.domain}`);
  else if (direct(b, a)) shared.push(`${b.domain} ${arrow} ${a.domain}`);
  return shared;
}

const LEGAL_SUFFIX = /[\s,]+(?:inc|llc|ltd|limited|gmbh|corp|co|ag|bv|plc|oy|ab|a\.?ş|şti)\.?$/;

/** "Made by Acme" or "© Acme" on one site, when the other site is acme.com. */
function namesOther(from: DomainDna, to: DomainDna): string[] {
  const own = registrableDomain(to.domain);
  const label = own.split(".")[0].replace(/-/g, "");
  if (label.length < 5) return [];
  return from.signals.siteIdentity
    .filter((v) => /^(?:credit|holder):/.test(v))
    .filter((v) => {
      const name = v.slice(v.indexOf(":") + 1).replace(LEGAL_SUFFIX, "");
      return name === own || name.replace(/[^\p{L}\p{N}]/gu, "") === label;
    })
    .map((v) => `${v} -> ${to.domain}`);
}

/** Shared values, plus a mailbox or policy that one site keeps on the other's domain. */
function sharedMailboxes(
  a: DomainDna,
  b: DomainDna,
  layer: "dmarcTargets" | "securityTxtSignals" | "siteIdentity"
): string[] {
  const onDomain = (from: DomainDna, to: DomainDna) =>
    from.signals[layer].filter((v) => {
      const host = v.match(
        /(?:(?:mailto|mail):[^@\s]+@|^policy:)([a-z0-9.-]+)$/
      )?.[1];
      return host !== undefined && isSameOrSubdomain(host, to.domain);
    });
  return uniqueSorted([
    ...intersect(a.signals[layer], b.signals[layer]),
    ...onDomain(a, b),
    ...onDomain(b, a),
    ...(layer === "siteIdentity" ? [...namesOther(a, b), ...namesOther(b, a)] : []),
  ]);
}

function hostsUnder(profile: DomainDna, domain: string): string[] {
  return [
    ...profile.signals.infraHosts,
    ...profile.signals.spfIncludes.map((host) => `spf:${host}`),
  ].filter((v) => isSameOrSubdomain(v.slice(v.indexOf(":") + 1), domain));
}

function sharedValues(
  a: DomainDna,
  b: DomainDna,
  layer: keyof DomainSignals
): string[] {
  switch (layer) {
    case "waybackDeletedTraces":
      return sharedHistory(a, b);
    case "dmarcTargets":
    case "securityTxtSignals":
    case "siteIdentity":
      return sharedMailboxes(a, b, layer);
    case "infraHosts":
      // Sharing a provider proves nothing. Using the other site's servers hints at
      // one owner, but its customers do the same, so it stays supporting.
      return uniqueSorted([
        ...hostsUnder(a, b.domain),
        ...hostsUnder(b, a.domain),
        ...intersect(a.signals.infraHosts, b.signals.infraHosts).filter((v) =>
          v.startsWith("nspair:")
        ),
      ]);
    case "tlsSanDomains":
      return sharedOrDirect(a, b, layer, "+");
    case "redirectTargets":
      return sharedOrDirect(a, b, layer, "->");
    default:
      return intersect(a.signals[layer], b.signals[layer]);
  }
}

export function comparePair(
  a: DomainDna,
  b: DomainDna,
  idfTable?: Map<string, number>
): PairReport {
  const evidence: AttributionMatch[] = [];
  let rawScore = 0;

  for (const rule of SIGNAL_RULES) {
    const shared = sharedValues(a, b, rule.key);
    if (shared.length === 0) continue;

    const strength: EvidenceStrength = shared.some(
      (v) => evidenceStrength(rule.key, v) === "ownership"
    )
      ? "ownership"
      : "supporting";

    // An account ID shared by the whole list is the finding, not noise, so
    // only supporting values are damped.
    const multiplier =
      idfTable && strength === "supporting"
        ? Math.max(...shared.map((v) => idfTable.get(`${rule.key}::${v}`) ?? 1))
        : 1;

    const bonus = Math.min((shared.length - 1) * 5, 15);
    const effectiveWeight = Math.round((rule.weight + bonus) * multiplier);
    rawScore += effectiveWeight;

    evidence.push({
      key: rule.key,
      category: rule.label,
      weight: rule.weight,
      effectiveWeight,
      strength,
      sharedValues: shared,
    });
  }

  const hasOwnership = evidence.some((e) => e.strength === "ownership");
  const capped = !hasOwnership && rawScore > SUPPORTING_ONLY_CAP;
  const score = capped ? SUPPORTING_ONLY_CAP : Math.min(rawScore, 100);

  let verdict = classifyVerdict(score);
  if (verdict === "DUSUK_BAGIMSIZ" && (a.status !== "ok" || b.status !== "ok")) {
    verdict = "YETERSIZ_VERI";
  }

  return { pair: [a.domain, b.domain], score, verdict, capped, evidence };
}

export function compareCorpus(
  profiles: DomainDna[],
  options?: ScoreOptions
): PairReport[] {
  const idfTable =
    options?.useIdf && profiles.length >= 3
      ? buildIdfTable(profiles)
      : undefined;

  const reports: PairReport[] = [];
  for (let i = 0; i < profiles.length; i++) {
    for (let j = i + 1; j < profiles.length; j++) {
      reports.push(comparePair(profiles[i], profiles[j], idfTable));
    }
  }

  return reports.sort((x, y) => y.score - x.score);
}
