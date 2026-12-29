import {
  DEFAULT_MAX_HTML_BYTES,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_USER_AGENT,
} from "../constants.js";
import { describeError, safeFetch } from "../net.js";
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
  const options = { timeoutMs, userAgent, maxBytes: DEFAULT_MAX_HTML_BYTES };
  try {
    const from = new Date();
    from.setFullYear(from.getFullYear() - 1);
    const fromStamp = from.toISOString().slice(0, 10).replace(/-/g, "");

    const index = await safeFetch(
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

    const snapshot = await safeFetch(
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
