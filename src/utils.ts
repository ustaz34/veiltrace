import { domainToASCII } from "node:url";
import { GENERIC_CDN_SUFFIXES } from "./constants.js";

const SECOND_LEVEL = new Set([
  "com", "co", "net", "org", "gov", "edu", "ac", "mil", "gen", "web", "info",
  "biz", "bel", "pol", "k12", "av", "dr", "name", "tv", "ne", "or", "go",
]);

/** Approximates the registrable domain without shipping the Public Suffix List. */
export function registrableDomain(host: string): string {
  const labels = host.toLowerCase().replace(/^\*\./, "").split(".");
  const isCountrySecondLevel =
    labels.length > 2 &&
    labels[labels.length - 1].length === 2 &&
    SECOND_LEVEL.has(labels[labels.length - 2]);
  return labels.slice(isCountrySecondLevel ? -3 : -2).join(".");
}

/** Accepts public DNS names only: no IPs, single labels or internal suffixes. */
export function isValidDomain(domain: string): boolean {
  return (
    domain.length <= 253 &&
    /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(
      domain
    ) &&
    !/\.(?:local|localhost|internal|intranet|lan|home|corp|arpa)$/.test(domain)
  );
}

/** Runs tasks with a fixed number in flight, keeping the input order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index], index);
    }
  };
  const workers = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

/** Scanned sites control these strings: drop control and direction-override characters. */
function cleanValue(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .slice(0, 300);
}

export function normalizeDomain(input: string): string {
  const host = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "")
    .replace(/^www\.(?=[^.]+\.)/, "");
  // Internationalised names (örnek.com) become their DNS form.
  return domainToASCII(host) || host;
}

export function isGenericCdn(host: string): boolean {
  const clean = host.replace(/^\*\./, "").toLowerCase();
  if (!clean || clean === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(clean)) {
    return true;
  }
  if (/(?:^|\.)google\.(?:com?\.)?[a-z]{2}$/.test(clean)) return true;
  return GENERIC_CDN_SUFFIXES.some(
    (suffix) => clean === suffix || clean.endsWith(`.${suffix}`)
  );
}

export function isSameOrSubdomain(host: string, domain: string): boolean {
  const cleanHost = host.replace(/^\*\./, "").toLowerCase();
  const cleanDomain = normalizeDomain(domain);
  return cleanHost === cleanDomain || cleanHost.endsWith(`.${cleanDomain}`);
}

export function uniqueSorted(items: string[]): string[] {
  return [...new Set(items.map(cleanValue).filter(Boolean))].sort();
}

export function intersect(a: string[], b: string[]): string[] {
  const setB = new Set(b);
  return a.filter((item) => setB.has(item));
}

export function parseDomainListText(content: string): string[] {
  const domains: string[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const normalized = normalizeDomain(line);
    if (normalized) domains.push(normalized);
  }
  return uniqueSorted(domains);
}
