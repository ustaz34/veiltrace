import {
  DEFAULT_CONCURRENCY,
  DEFAULT_MAX_BUNDLE_BYTES,
  DEFAULT_MAX_BUNDLES,
  DEFAULT_MAX_HTML_BYTES,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_USER_AGENT,
} from "./constants.js";
import { collectDnsSignals, parseDnsTxtRecords } from "./extractors/dns.js";
import {
  extractCspCustomDomains,
  extractCustomHeaderSignature,
  extractMetaVerifications,
  extractReportingEndpoints,
  extractTelemetryIds,
} from "./extractors/http.js";
import {
  collectInfraHosts,
  extractSiteIdentity,
  isScriptRendered,
  parseInfraHosts,
} from "./extractors/identity.js";
import {
  analyzeBundlePayloads,
  fetchAndAnalyzeBundles,
} from "./extractors/jsBundle.js";
import {
  fetchFaviconHash,
  fetchSecurityTxtSignals,
  fetchTlsSanDomains,
  hashFaviconBytes,
  parseSecurityTxt,
  parseTlsSan,
} from "./extractors/silentSignals.js";
import {
  extractDeletedHistoricalTraces,
  fetchWaybackDeletedTraces,
} from "./extractors/wayback.js";
import { describeError, safeFetch } from "./net.js";
import type {
  AnalyzeOptions,
  DomainDna,
  FetchStatus,
  OfflineDomainFixture,
} from "./types.js";
import {
  isValidDomain,
  mapLimit,
  normalizeDomain,
  registrableDomain,
  uniqueSorted,
} from "./utils.js";

const CHALLENGE_TITLE =
  /<title>\s*(?:just a moment|attention required|vercel security checkpoint|access denied|ddos-guard|checking your browser|verifying you are human)/i;

/** Tells a real page from an error or bot-challenge page served in its place. */
export function classifyResponse(
  status: number,
  headers: Headers,
  html: string
): Extract<FetchStatus, "ok" | "blocked" | "http_error"> {
  if (
    headers.get("cf-mitigated") === "challenge" ||
    headers.has("x-vercel-mitigated") ||
    CHALLENGE_TITLE.test(html.slice(0, 20_000)) ||
    [401, 403, 429].includes(status)
  ) {
    return "blocked";
  }
  return status >= 200 && status < 300 ? "ok" : "http_error";
}

interface PageResult {
  status: FetchStatus;
  httpStatus?: number;
  fetchedUrl: string | null;
  error?: string;
  html: string;
  headers: Headers;
  redirectTargets: string[];
}

async function fetchPage(
  domain: string,
  timeoutMs: number,
  userAgent: string
): Promise<PageResult> {
  const empty = { html: "", headers: new Headers(), redirectTargets: [] };
  try {
    const res = await safeFetch(`https://${domain}/`, {
      timeoutMs,
      userAgent,
      maxBytes: DEFAULT_MAX_HTML_BYTES,
      accept: "text/html,application/xhtml+xml",
    });
    const html = res.text();
    const base = { httpStatus: res.status, fetchedUrl: res.url };

    // The destination's signals describe the destination, not this domain.
    const finalHost = normalizeDomain(new URL(res.url).hostname);
    if (registrableDomain(finalHost) !== registrableDomain(domain)) {
      return {
        ...empty,
        ...base,
        status: "redirected",
        redirectTargets: [`redirect:${finalHost}`],
      };
    }

    const status = classifyResponse(res.status, res.headers, html);
    if (status !== "ok") {
      return { ...empty, ...base, status, error: `HTTP ${res.status}` };
    }
    return { ...empty, ...base, status, html, headers: res.headers };
  } catch (err) {
    return {
      ...empty,
      status: "unreachable",
      fetchedUrl: null,
      error: describeError(err),
    };
  }
}

export async function analyzeDomain(
  rawInput: string,
  options?: AnalyzeOptions
): Promise<DomainDna> {
  const domain = normalizeDomain(rawInput);
  if (!isValidDomain(domain)) {
    throw new Error(`Geçersiz alan adı: ${rawInput}`);
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const scanBundles = options?.scanBundles ?? true;
  const scanSilentSignals = options?.scanSilentSignals ?? true;
  const userAgent = options?.userAgent ?? DEFAULT_USER_AGENT;
  const warnings: string[] = [];

  const [dnsSignals, infraHosts, tlsSanDomains, page] = await Promise.all([
    collectDnsSignals(domain, warnings),
    collectInfraHosts(domain),
    scanSilentSignals
      ? fetchTlsSanDomains(domain, Math.min(timeoutMs, 5_000), warnings)
      : [],
    fetchPage(domain, timeoutMs, userAgent),
  ]);

  const { html, headers } = page;
  const readable = page.status === "ok" && page.fetchedUrl !== null;
  const base = readable ? page.fetchedUrl! : `https://${domain}/`;

  const [bundles, faviconHashes, securityTxtSignals] = await Promise.all([
    scanBundles && readable
      ? fetchAndAnalyzeBundles(html, base, domain, {
          maxBundles: options?.maxBundles ?? DEFAULT_MAX_BUNDLES,
          maxBundleBytes: options?.maxBundleBytes ?? DEFAULT_MAX_BUNDLE_BYTES,
          timeoutMs,
          userAgent,
        })
      : undefined,
    scanSilentSignals && readable
      ? fetchFaviconHash(html, base, timeoutMs, userAgent)
      : [],
    scanSilentSignals && (readable || page.status === "blocked")
      ? fetchSecurityTxtSignals(base, timeoutMs, userAgent)
      : [],
  ]);

  const telemetryIds = uniqueSorted([
    ...extractTelemetryIds(html),
    ...(bundles?.telemetryIds ?? []),
  ]);
  const bundleGhostConstants = bundles?.ghostConstants ?? [];

  const scriptRendered = readable && isScriptRendered(html);
  if (scriptRendered) {
    warnings.push("Sayfa içeriği JavaScript ile yükleniyor, metni okunamadı");
  }

  let waybackDeletedTraces: string[] = [];
  let archivedAt: string | undefined;
  if (options?.includeHistory) {
    const history = await fetchWaybackDeletedTraces(
      domain,
      telemetryIds,
      bundleGhostConstants,
      timeoutMs,
      userAgent
    );
    waybackDeletedTraces = history.traces;
    archivedAt = history.snapshot;
    if (history.warning) warnings.push(history.warning);
    if (!readable && waybackDeletedTraces.length > 0) {
      warnings.push(
        "Wayback: canlı sayfa okunamadı, arşivdeki izlerin silindiği doğrulanamadı"
      );
    }
  }

  return {
    domain,
    status: page.status,
    httpStatus: page.httpStatus,
    fetchedUrl: page.fetchedUrl,
    error: page.error,
    warnings,
    scriptRendered,
    archivedAt,
    signals: {
      ...dnsSignals,
      dnsVerifications: uniqueSorted([
        ...dnsSignals.dnsVerifications,
        ...extractMetaVerifications(html),
      ]),
      telemetryIds,
      cspCustomDomains: extractCspCustomDomains(
        headers.get("content-security-policy"),
        domain
      ),
      reportingEndpoints: extractReportingEndpoints(headers),
      customHeaderSignature: extractCustomHeaderSignature(headers),
      bundleGhostConstants,
      faviconHashes,
      securityTxtSignals,
      tlsSanDomains,
      waybackDeletedTraces,
      redirectTargets: page.redirectTargets,
      siteIdentity: extractSiteIdentity(html, domain),
      infraHosts,
    },
    bundleScan: bundles?.summary,
  };
}

export interface AnalyzeManyOptions extends AnalyzeOptions {
  /** Domains analysed at the same time (default: 6). */
  concurrency?: number;
  onProgress?: (done: number, total: number, profile: DomainDna) => void;
}

/** Analyses a list with bounded concurrency; duplicates are analysed once. */
export async function analyzeDomains(
  inputs: string[],
  options: AnalyzeManyOptions = {}
): Promise<DomainDna[]> {
  const domains = [...new Set(inputs.map(normalizeDomain))];
  const invalid = domains.filter((d) => !isValidDomain(d));
  if (invalid.length > 0) {
    throw new Error(`Geçersiz alan adı: ${invalid.join(", ")}`);
  }

  let done = 0;
  return mapLimit(
    domains,
    options.concurrency ?? DEFAULT_CONCURRENCY,
    async (domain) => {
      const profile = await analyzeDomain(domain, options);
      options.onProgress?.(++done, domains.length, profile);
      return profile;
    }
  );
}

export function analyzeOfflineFixture(fixture: OfflineDomainFixture): DomainDna {
  const domain = normalizeDomain(fixture.domain);
  const dnsSignals = parseDnsTxtRecords(
    fixture.rootTxt ?? [],
    fixture.dmarcTxt ?? []
  );

  const headers = new Headers(fixture.headers ?? {});
  const html = fixture.html ?? "";
  const bundles = analyzeBundlePayloads(fixture.bundles ?? {}, domain);
  const telemetryIds = uniqueSorted([
    ...extractTelemetryIds(html),
    ...bundles.telemetryIds,
  ]);

  return {
    domain,
    status: "ok",
    fetchedUrl: fixture.fetchedUrl ?? `https://${domain}/`,
    warnings: [],
    signals: {
      ...dnsSignals,
      dnsVerifications: uniqueSorted([
        ...dnsSignals.dnsVerifications,
        ...extractMetaVerifications(html),
      ]),
      telemetryIds,
      cspCustomDomains: extractCspCustomDomains(
        headers.get("content-security-policy"),
        domain
      ),
      reportingEndpoints: extractReportingEndpoints(headers),
      customHeaderSignature: extractCustomHeaderSignature(headers),
      bundleGhostConstants: bundles.ghostConstants,
      faviconHashes: fixture.faviconContent
        ? [hashFaviconBytes(fixture.faviconContent)]
        : [],
      securityTxtSignals: parseSecurityTxt(fixture.securityTxt ?? ""),
      tlsSanDomains: parseTlsSan(fixture.tlsSanRaw, domain),
      waybackDeletedTraces: extractDeletedHistoricalTraces(
        fixture.historicalHtml ?? "",
        telemetryIds,
        bundles.ghostConstants,
        domain
      ),
      redirectTargets: [],
      siteIdentity: extractSiteIdentity(html, domain),
      infraHosts: parseInfraHosts(
        fixture.nameservers ?? [],
        fixture.mailServers ?? [],
        domain
      ),
    },
    bundleScan: bundles.summary,
  };
}
