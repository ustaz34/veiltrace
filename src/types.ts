export interface DomainSignals {
  dnsVerifications: string[];
  dmarcTargets: string[];
  spfIncludes: string[];
  telemetryIds: string[];
  cspCustomDomains: string[];
  reportingEndpoints: string[];
  customHeaderSignature: string[];
  bundleGhostConstants: string[];
  faviconHashes: string[];
  securityTxtSignals: string[];
  tlsSanDomains: string[];
  waybackDeletedTraces: string[];
  redirectTargets: string[];
  siteIdentity: string[];
  infraHosts: string[];
}

export interface BundleScanSummary {
  discoveredUrls: string[];
  scannedUrls: string[];
  skippedCount: number;
  errors: string[];
}

/**
 * ok          the page was read
 * redirected  the domain forwards to another site; that site's signals are not attributed to it
 * blocked     a bot challenge or 401/403/429 was returned instead of the page
 * http_error  any other non-2xx answer
 * unreachable no HTTP answer at all
 */
export type FetchStatus =
  | "ok"
  | "redirected"
  | "blocked"
  | "http_error"
  | "unreachable";

export interface DomainDna {
  domain: string;
  status: FetchStatus;
  httpStatus?: number;
  fetchedUrl: string | null;
  error?: string;
  /** Lookups that failed, so that "nothing found" is never confused with "not checked". */
  warnings: string[];
  /** Capture time of the archived copy that was compared (YYYYMMDDhhmmss). */
  archivedAt?: string;
  /** The served page is almost empty and filled by scripts, which are not run. */
  scriptRendered?: boolean;
  signals: DomainSignals;
  bundleScan?: BundleScanSummary;
}

export interface AttributionMatch {
  key: keyof DomainSignals;
  category: string;
  weight: number;
  /** Points this layer contributed, including the multi-value bonus. */
  effectiveWeight: number;
  /** "ownership" values point to one operator; "supporting" ones only back them up. */
  strength: EvidenceStrength;
  sharedValues: string[];
}

export type EvidenceStrength = "ownership" | "supporting";

export type AttributionVerdict =
  | "YETERSIZ_VERI"
  | "YUKSEK_ESLESME"
  | "ORTA_SUPHE"
  | "DUSUK_BAGIMSIZ";

export interface PairReport {
  pair: [string, string];
  score: number;
  verdict: AttributionVerdict;
  /** True when only supporting evidence was shared and the score was held below the cluster threshold. */
  capped: boolean;
  evidence: AttributionMatch[];
}

export interface DomainCluster {
  id: number;
  domains: string[];
  avgScore: number;
  maxScore: number;
  topSignals: string[];
}

export interface ClusteringResult {
  threshold: number;
  clusters: DomainCluster[];
  /** Fully read, and linked to nothing. */
  isolatedDomains: string[];
  /** Linked to nothing, but the page could not be read, so no conclusion is possible. */
  inconclusiveDomains: string[];
}

export interface AnalyzeOptions {
  /** HTTP request timeout in milliseconds (default: 10000). */
  timeoutMs?: number;
  /** Scan same-origin JS bundles referenced in HTML (default: true). */
  scanBundles?: boolean;
  /** Maximum number of same-origin JS bundles to fetch per domain (default: 3). */
  maxBundles?: number;
  /** Maximum byte size per JS bundle (default: 1.5 MB). */
  maxBundleBytes?: number;
  /** Collect silent signals: favicon hash, security.txt, and TLS SAN (default: true). */
  scanSilentSignals?: boolean;
  /** Query Wayback CDX API for historical deleted traces (default: false). */
  includeHistory?: boolean;
  /** Custom User-Agent header. */
  userAgent?: string;
}

export interface ScoreOptions {
  /** Apply Inverse Document Frequency (IDF) dampening across 3+ domains. */
  useIdf?: boolean;
}

export interface OfflineDomainFixture {
  domain: string;
  fetchedUrl?: string;
  rootTxt?: string[];
  dmarcTxt?: string[];
  headers?: Record<string, string>;
  html?: string;
  bundles?: Record<string, string>;
  faviconContent?: string;
  securityTxt?: string;
  tlsSanRaw?: string;
  nameservers?: string[];
  mailServers?: string[];
  historicalHtml?: string;
}

export interface OfflineScenarioFixture {
  name: string;
  description: string;
  domains: OfflineDomainFixture[];
}
