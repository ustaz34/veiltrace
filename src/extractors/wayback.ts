import {
  DEFAULT_MAX_HTML_BYTES,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_USER_AGENT,
} from "../constants.js";
import {
  describeError,
  safeFetch,
  type SafeFetchOptions,
  type SafeResponse,
} from "../net.js";
import { uniqueSorted } from "../utils.js";
import { extractTelemetryIds } from "./http.js";
import { extractBundleGhostConstants } from "./jsBundle.js";

/**
 * Pure diff helper: finds high-entropy telemetry IDs and ghost constants
 * present in a historical HTML snapshot that have since been removed from live HTML.
 */
export function extractDeletedHistoricalTraces(
  historicalHtml: string,
  currentTelemetryIds: string[],
  currentGhostConstants: string[],
  selfDomain: string
): string[] {
  if (!historicalHtml) return [];

  const currentSet = new Set([...currentTelemetryIds, ...currentGhostConstants]);
  const historicTelemetry = extractTelemetryIds(historicalHtml);
  const historicConstants = extractBundleGhostConstants(historicalHtml, selfDomain);

  const deleted: string[] = [];
  for (const item of [...historicTelemetry, ...historicConstants]) {
    if (!currentSet.has(item)) {
      deleted.push(`wayback:${item}`);
    }
  }

  return uniqueSorted(deleted);
}

const ARCHIVE_GAP_MS = 1_500;
const ARCHIVE_RETRY_MS = [10_000, 30_000];
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const ARCHIVE_PAUSE_MS = 10 * 60_000;
let archiveQueue: Promise<unknown> = Promise.resolve();
let archivePausedUntil = 0;

/**
 * The archive answers 429 to parallel clients, so requests go one at a time.
 * If it keeps refusing, the remaining sites skip it instead of waiting in turn.
 */
function archiveFetch(
  url: string,
  options: SafeFetchOptions
): Promise<SafeResponse> {
  const request = archiveQueue.then(async () => {
    if (Date.now() < archivePausedUntil) {
      throw new Error("istek sınırı aşıldı, bu site için atlandı");
    }
    let res = await safeFetch(url, options);
    for (const wait of ARCHIVE_RETRY_MS) {
      if (res.status !== 429) break;
      await sleep(wait);
      res = await safeFetch(url, options);
    }
    if (res.status === 429) archivePausedUntil = Date.now() + ARCHIVE_PAUSE_MS;
    return res;
  });
  archiveQueue = request.then(
    () => sleep(ARCHIVE_GAP_MS),
    () => {}
  );
  return request;
}

export interface WaybackResult {
  traces: string[];
  /** Set when the archive could not be read, as opposed to holding nothing. */
  warning?: string;
}

/**
 * Reads the oldest archived copy from the last 12 months and returns the traces
 * that the live site no longer carries.
 */
export async function fetchWaybackDeletedTraces(
  domain: string,
  currentTelemetryIds: string[],
  currentGhostConstants: string[],
  timeoutMs = DEFAULT_TIMEOUT_MS,
  userAgent = DEFAULT_USER_AGENT
): Promise<WaybackResult> {
  // The archive is slower than the sites it stores.
  const options = { timeoutMs: Math.max(timeoutMs, 30_000), userAgent, maxBytes: DEFAULT_MAX_HTML_BYTES };
  try {
    const from = new Date();
    from.setFullYear(from.getFullYear() - 1);
    const fromStamp = from.toISOString().slice(0, 10).replace(/-/g, "");

    const index = await archiveFetch(
      `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}` +
        `&from=${fromStamp}&output=json&fl=timestamp,original&filter=statuscode:200&limit=1`,
      options
    );
    if (!index.ok) {
      return { traces: [], warning: `Wayback: HTTP ${index.status}` };
    }

    const body = index.text().trim();
    const rows = (body ? JSON.parse(body) : []) as string[][];
    const [timestamp, originalUrl] = rows[1] ?? [];
    if (!timestamp || !originalUrl) return { traces: [] };

    const snapshot = await archiveFetch(
      `https://web.archive.org/web/${timestamp}id_/${originalUrl}`,
      options
    );
    if (!snapshot.ok) {
      return { traces: [], warning: `Wayback: HTTP ${snapshot.status}` };
    }

    return {
      traces: extractDeletedHistoricalTraces(
        snapshot.text(),
        currentTelemetryIds,
        currentGhostConstants,
        domain
      ),
    };
  } catch (err) {
    return { traces: [], warning: `Wayback: ${describeError(err)}` };
  }
}
