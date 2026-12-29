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
const ARCHIVE_RECONNECT_MS = [3_000, 8_000];
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const ARCHIVE_PAUSE_MS = 10 * 60_000;
let archiveQueue: Promise<unknown> = Promise.resolve();
let archivePausedUntil = 0;
let archiveFailures = 0;

/** The archive drops connections now and then, so a failed one is tried again. */
async function connect(
  url: string,
  options: SafeFetchOptions
): Promise<SafeResponse> {
  for (const wait of ARCHIVE_RECONNECT_MS) {
    try {
      return await safeFetch(url, options);
    } catch {
      await sleep(wait);
    }
  }
  return safeFetch(url, options);
}

class ArchivePausedError extends Error {}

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
      throw new ArchivePausedError("arşiv yanıt vermiyor, bu site için atlandı");
    }
    let res = await connect(url, options);
    for (const wait of ARCHIVE_RETRY_MS) {
      if (res.status !== 429 && res.status !== 503) break;
      await sleep(wait);
      res = await safeFetch(url, options);
    }
    if (res.status === 429 || res.status === 503) archivePausedUntil = Date.now() + ARCHIVE_PAUSE_MS;
    return res;
  });
  archiveQueue = request.then(
    () => {
      archiveFailures = 0;
      return sleep(ARCHIVE_GAP_MS);
    },
    (err: unknown) => {
      if (err instanceof ArchivePausedError) return;
      // Two dropped connections in a row mean this address is shut out.
      if (++archiveFailures === 2) {
        archivePausedUntil = Date.now() + ARCHIVE_PAUSE_MS;
        archiveFailures = 0;
      }
    }
  );
  return request;
}

export interface WaybackResult {
  traces: string[];
  /** Capture time of the copy that was read, as YYYYMMDDhhmmss. */
  snapshot?: string;
  /** Set when the archive could not be read, as opposed to holding nothing. */
  warning?: string;
}

/**
 * Reads the archived copy from about a year ago and returns the traces that
 * the live site no longer carries.
 */
export async function fetchWaybackDeletedTraces(
  domain: string,
  currentTelemetryIds: string[],
  currentGhostConstants: string[],
  timeoutMs = DEFAULT_TIMEOUT_MS,
  userAgent = DEFAULT_USER_AGENT
): Promise<WaybackResult> {
  const options = {
    // The archive is slower than the sites it stores.
    timeoutMs: Math.max(timeoutMs, 30_000),
    userAgent,
    maxBytes: DEFAULT_MAX_HTML_BYTES,
  };
  try {
    // A date without an exact copy redirects to the nearest one, so a single
    // request is enough and the rate-limited search index is never needed.
    const yearAgo = new Date();
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    const stamp = yearAgo.toISOString().slice(0, 10).replace(/-/g, "");
    const res = await archiveFetch(
      `https://web.archive.org/web/${stamp}id_/https://${domain}/`,
      options
    );
    if (res.status === 404) {
      return { traces: [], warning: "Wayback: arşiv kopyası bulunamadı" };
    }
    if (!res.ok) return { traces: [], warning: `Wayback: HTTP ${res.status}` };

    // The nearest copy can be many years old and show a previous owner's site.
    const snapshot = res.url.match(/\/web\/(\d{14})/)?.[1];
    if (snapshot && Number(snapshot.slice(0, 8)) < Number(stamp) - 10_000) {
      return {
        traces: [],
        warning: `Wayback: yakın tarihli kopya yok, en yakını ${snapshot.slice(0, 4)} yılından`,
      };
    }

    return {
      snapshot,
      traces: extractDeletedHistoricalTraces(
        res.text(),
        currentTelemetryIds,
        currentGhostConstants,
        domain
      ),
    };
  } catch (err) {
    return { traces: [], warning: `Wayback: ${describeError(err)}` };
  }
}
