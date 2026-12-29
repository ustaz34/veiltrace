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
      if (res.status !== 429 && res.status !== 503) break;
      await sleep(wait);
      res = await safeFetch(url, options);
    }
    if (res.status === 429 || res.status === 503) archivePausedUntil = Date.now() + ARCHIVE_PAUSE_MS;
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
  /** Capture time of the copy that was read, as YYYYMMDDhhmmss. */
  snapshot?: string;
  /** Set when the archive could not be read, as opposed to holding nothing. */
  warning?: string;
}

interface Snapshot {
  timestamp: string;
  original: string;
}

class ArchiveError extends Error {}

async function readArchive(
  url: string,
  options: SafeFetchOptions
): Promise<string> {
  const res = await archiveFetch(url, options);
  if (!res.ok) throw new ArchiveError(`HTTP ${res.status}`);
  return res.text().trim();
}

/**
 * Asks the availability API first: it is meant for single lookups. It misses
 * some captures, so the heavier CDX index is asked only when it finds none.
 */
async function findSnapshot(
  domain: string,
  options: SafeFetchOptions
): Promise<Snapshot | undefined> {
  const from = new Date();
  from.setFullYear(from.getFullYear() - 1);
  const stamp = from.toISOString().slice(0, 10).replace(/-/g, "");

  const answer = JSON.parse(
    (await readArchive(
      `https://archive.org/wayback/available?url=${encodeURIComponent(domain)}&timestamp=${stamp}`,
      options
    )) || "{}"
  ) as {
    archived_snapshots?: { closest?: { timestamp?: string; status?: string } };
  };
  const closest = answer.archived_snapshots?.closest;
  if (closest?.timestamp && closest.status === "200") {
    return { timestamp: closest.timestamp, original: `https://${domain}/` };
  }

  const rows = JSON.parse(
    (await readArchive(
      `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}` +
        `&from=${stamp}&output=json&fl=timestamp,original&filter=statuscode:200&limit=1`,
      options
    )) || "[]"
  ) as string[][];
  const [timestamp, original] = rows[1] ?? [];
  return timestamp && original ? { timestamp, original } : undefined;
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
    const found = await findSnapshot(domain, options);
    if (!found) return { traces: [], warning: "Wayback: arşiv kopyası bulunamadı" };

    const html = await readArchive(
      `https://web.archive.org/web/${found.timestamp}id_/${found.original}`,
      options
    );
    return {
      snapshot: found.timestamp,
      traces: extractDeletedHistoricalTraces(
        html,
        currentTelemetryIds,
        currentGhostConstants,
        domain
      ),
    };
  } catch (err) {
    return { traces: [], warning: `Wayback: ${describeError(err)}` };
  }
}
