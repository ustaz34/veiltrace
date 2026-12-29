import {
  DEFAULT_MAX_BUNDLE_BYTES,
  DEFAULT_MAX_BUNDLES,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_USER_AGENT,
} from "../constants.js";
import type { BundleScanSummary } from "../types.js";
import { isGenericCdn, isSameOrSubdomain, uniqueSorted } from "../utils.js";
import { safeFetch } from "../net.js";
import { extractTelemetryIds } from "./http.js";

function bundlePriorityScore(pathname: string): number {
  const p = pathname.toLowerCase();
  if (/vendor|polyfill|chunk-vendors|framework|react-dom/.test(p)) return 10;
  if (/_next\/static\/chunks\/(pages\/_app|app\/layout|main-)/.test(p)) return 100;
  if (/\/assets\/(index|main|app)-[a-z0-9_-]+\.js/.test(p)) return 95;
  if (/_nuxt\/(entry|app)/.test(p)) return 90;
  if (/(^|\/)(main|app|index|bundle)(\.[a-z0-9_-]+)?\.js$/.test(p)) return 85;
  if (/_next\/static\/chunks\//.test(p)) return 70;
  return 50;
}

export function discoverSameOriginBundles(
  html: string,
  baseUrl: string,
  maxBundles = DEFAULT_MAX_BUNDLES
): { selected: string[]; totalDiscovered: number } {
  if (!html || maxBundles <= 0) {
    return { selected: [], totalDiscovered: 0 };
  }

  let parsedBase: URL;
  try {
    parsedBase = new URL(baseUrl);
  } catch {
    return { selected: [], totalDiscovered: 0 };
  }

  const rawPaths: string[] = [];

  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    rawPaths.push(m[1]);
  }
  for (const m of html.matchAll(
    /<link\b[^>]*rel=["']modulepreload["'][^>]*href=["']([^"']+)["'][^>]*>/gi
  )) {
    rawPaths.push(m[1]);
  }
  for (const m of html.matchAll(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']modulepreload["'][^>]*>/gi
  )) {
    rawPaths.push(m[1]);
  }

  const candidates = new Map<string, number>();

  for (const raw of rawPaths) {
    if (!raw || raw.startsWith("data:") || raw.startsWith("blob:")) continue;
    let resolved: URL;
    try {
      resolved = new URL(raw, parsedBase);
    } catch {
      continue;
    }

    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") continue;
    if (!isSameOrSubdomain(resolved.hostname, parsedBase.hostname)) continue;
    if (!/\.(m?js)(\?|$)/i.test(resolved.pathname)) continue;

    const canonical = resolved.toString();
    if (!candidates.has(canonical)) {
      candidates.set(canonical, bundlePriorityScore(resolved.pathname));
    }
  }

  const sorted = [...candidates.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([url]) => url);

  return {
    selected: sorted.slice(0, maxBundles),
    totalDiscovered: sorted.length,
  };
}

export function extractBundleGhostConstants(
  jsCode: string,
  selfDomain: string
): string[] {
  if (!jsCode) return [];
  const constants: string[] = [];

  const bucketPatterns: Array<{ prefix: string; regex: RegExp }> = [
    {
      prefix: "s3_bucket",
      regex: /https?:\/\/([a-z0-9.-]+)\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com/gi,
    },
    {
      prefix: "r2_bucket",
      regex: /https?:\/\/(pub-[a-f0-9]+\.r2\.dev)/gi,
    },
    {
      prefix: "gcs_bucket",
      regex: /https?:\/\/storage\.googleapis\.com\/([a-z0-9._-]{3,63})/gi,
    },
    {
      prefix: "firebase_db",
      regex: /https?:\/\/([a-z0-9-]+)\.firebaseio\.com/gi,
    },
  ];

  for (const { prefix, regex } of bucketPatterns) {
    for (const m of jsCode.matchAll(regex)) {
      if (m[1]) constants.push(`${prefix}:${m[1].toLowerCase()}`);
    }
  }

  const urlRegex = /(?:https?|wss?):\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)?(\/[a-z0-9_\/-]*)?/gi;
  for (const m of jsCode.matchAll(urlRegex)) {
    const host = m[1].toLowerCase();
    const path = (m[2] ?? "").toLowerCase();

    if (isSameOrSubdomain(host, selfDomain) || isGenericCdn(host)) continue;
    if (
      host.endsWith(".amazonaws.com") ||
      host.endsWith(".r2.dev") ||
      host.endsWith(".firebaseio.com") ||
      host.endsWith(".supabase.co")
    ) {
      continue;
    }

    const looksOperational =
      /(^|\.)(api|staging|stage|dev|internal|ops|admin|auth|graphql|ws|socket|cdn|static|assets|gw|gateway)\./i.test(
        host
      ) ||
      /^\/(api|v[1-9]|graphql|webhook|ws|auth)(\/|$)/i.test(path);

    if (looksOperational) {
      constants.push(`api_host:${host}`);
    }
  }

  for (const m of jsCode.matchAll(
    /\/\/[#@]\s*sourceMappingURL=(https?:\/\/[^\s'"]+)/gi
  )) {
    try {
      const mapUrl = new URL(m[1]);
      if (!isGenericCdn(mapUrl.hostname)) {
        constants.push(`sourcemap_host:${mapUrl.hostname.toLowerCase()}`);
      }
    } catch {
      // Ignore malformed sourceMappingURL
    }
  }

  return uniqueSorted(constants);
}

export interface BundleExtractionResult {
  telemetryIds: string[];
  ghostConstants: string[];
  summary: BundleScanSummary;
}

export function analyzeBundlePayloads(
  payloads: Record<string, string>,
  selfDomain: string
): BundleExtractionResult {
  const telemetryIds: string[] = [];
  const ghostConstants: string[] = [];
  const scannedUrls = Object.keys(payloads);

  for (const code of Object.values(payloads)) {
    telemetryIds.push(...extractTelemetryIds(code));
    ghostConstants.push(...extractBundleGhostConstants(code, selfDomain));
  }

  return {
    telemetryIds: uniqueSorted(telemetryIds),
    ghostConstants: uniqueSorted(ghostConstants),
    summary: {
      discoveredUrls: scannedUrls,
      scannedUrls,
      skippedCount: 0,
      errors: [],
    },
  };
}

export async function fetchAndAnalyzeBundles(
  html: string,
  baseUrl: string,
  selfDomain: string,
  options?: {
    maxBundles?: number;
    maxBundleBytes?: number;
    timeoutMs?: number;
    userAgent?: string;
  }
): Promise<BundleExtractionResult> {
  const maxBundles = options?.maxBundles ?? DEFAULT_MAX_BUNDLES;
  const maxBundleBytes = options?.maxBundleBytes ?? DEFAULT_MAX_BUNDLE_BYTES;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const userAgent = options?.userAgent ?? DEFAULT_USER_AGENT;

  const { selected, totalDiscovered } = discoverSameOriginBundles(
    html,
    baseUrl,
    maxBundles
  );

  const payloads: Record<string, string> = {};
  const errors: string[] = [];

  await Promise.all(
    selected.map(async (url) => {
      try {
        const res = await safeFetch(url, {
          timeoutMs,
          userAgent,
          maxBytes: maxBundleBytes,
          accept: "application/javascript, text/javascript, */*;q=0.1",
        });

        if (!res.ok) {
          errors.push(`${url} -> HTTP ${res.status}`);
          return;
        }

        if (res.truncated) {
          errors.push(`${url} -> ilk ${maxBundleBytes} bayt okundu`);
        }
        payloads[url] = res.text();
      } catch (err) {
        errors.push(
          `${url} -> ${err instanceof Error ? err.message : String(err)}`
        );
      }
    })
  );

  const extracted = analyzeBundlePayloads(payloads, selfDomain);
  return {
    telemetryIds: extracted.telemetryIds,
    ghostConstants: extracted.ghostConstants,
    summary: {
      discoveredUrls: selected,
      scannedUrls: Object.keys(payloads),
      skippedCount: Math.max(0, totalDiscovered - selected.length),
      errors,
    },
  };
}
