import { createHash } from "node:crypto";
import tls from "node:tls";
import {
  DEFAULT_TIMEOUT_MS,
  DEFAULT_USER_AGENT,
  MAX_SAN_ORGANISATIONS,
} from "../constants.js";
import { assertPublicHost, safeFetch } from "../net.js";
import {
  isGenericCdn,
  isSameOrSubdomain,
  registrableDomain,
  uniqueSorted,
} from "../utils.js";

/**
 * Computes a compact SHA-256 fingerprint for favicon binary or text payloads.
 */
export function hashFaviconBytes(data: Uint8Array | Buffer | string): string {
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 16);
  return `fav:sha256:${hash}`;
}

/**
 * Extracts Contact, Encryption, and Policy attribution tokens from /.well-known/security.txt.
 */
export function parseSecurityTxt(content: string): string[] {
  if (!content) return [];
  const signals: string[] = [];

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const match = line.match(/^(contact|encryption|hiring|policy)\s*:\s*(.+)$/i);
    if (!match) continue;

    const key = match[1].toLowerCase();
    const val = match[2].trim().toLowerCase();
    if (val) {
      signals.push(`sectxt:${key}:${val}`);
    }
  }

  return uniqueSorted(signals);
}

/**
 * Parses a TLS certificate's subjectaltname string (e.g. "DNS:a.com, DNS:b.com")
 * and returns non-generic, non-self co-hosted domains.
 */
export function parseTlsSan(
  subjectAltName: string | undefined,
  selfDomain: string
): string[] {
  if (!subjectAltName) return [];
  const domains: string[] = [];
  const organisations = new Set<string>();

  for (const part of subjectAltName.split(",")) {
    const trimmed = part.trim();
    if (!trimmed.toUpperCase().startsWith("DNS:")) continue;
    const host = trimmed.slice(4).trim().toLowerCase().replace(/^\*\./, "");
    if (!host) continue;
    organisations.add(registrableDomain(host));
    if (isSameOrSubdomain(host, selfDomain) || isGenericCdn(host)) continue;
    domains.push(`tls_san:${host}`);
  }

  // A certificate this broad belongs to a hosting company, not to one operator.
  if (organisations.size > MAX_SAN_ORGANISATIONS) return [];
  return uniqueSorted(domains);
}

/**
 * Discovers favicon URL from HTML <link rel="icon"> or falls back to /favicon.ico.
 */
export function resolveFaviconUrl(html: string, baseUrl: string): string {
  try {
    const parsedBase = new URL(baseUrl);
    for (const [tag] of html.matchAll(/<link\b[^>]{0,2000}>/gi)) {
      const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1].toLowerCase();
      if (!rel?.split(/\s+/).includes("icon")) continue;
      const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
      if (href && !href.startsWith("data:")) {
        return new URL(href, parsedBase).toString();
      }
    }
    return new URL("/favicon.ico", parsedBase).toString();
  } catch {
    return `${baseUrl.replace(/\/+$/, "")}/favicon.ico`;
  }
}

export async function fetchFaviconHash(
  html: string,
  baseUrl: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  userAgent = DEFAULT_USER_AGENT
): Promise<string[]> {
  const url = resolveFaviconUrl(html, baseUrl);
  try {
    const res = await safeFetch(url, { timeoutMs, userAgent, maxBytes: 500_000 });
    if (!res.ok) return [];
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (ct.includes("text/html")) return [];
    const buf = res.body;
    if (res.truncated || buf.byteLength < 16) return [];
    return [hashFaviconBytes(buf)];
  } catch {
    return [];
  }
}

export async function fetchSecurityTxtSignals(
  baseUrl: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  userAgent = DEFAULT_USER_AGENT
): Promise<string[]> {
  let target: string;
  try {
    target = new URL("/.well-known/security.txt", baseUrl).toString();
  } catch {
    return [];
  }

  try {
    const res = await safeFetch(target, {
      timeoutMs,
      userAgent,
      maxBytes: 50_000,
      accept: "text/plain",
    });
    if (!res.ok) return [];
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (ct.includes("text/html")) return [];
    if (res.truncated) return [];
    return parseSecurityTxt(res.text());
  } catch {
    return [];
  }
}

export async function fetchTlsSanDomains(
  domain: string,
  timeoutMs = 5_000,
  warnings: string[] = []
): Promise<string[]> {
  try {
    await assertPublicHost(domain);
  } catch {
    return [];
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (vals: string[]) => {
      if (!settled) {
        settled = true;
        resolve(vals);
      }
    };

    try {
      const socket = tls.connect(
        {
          host: domain,
          port: 443,
          servername: domain,
          // Only the public certificate is read; nothing is sent or trusted.
          rejectUnauthorized: false,
          timeout: timeoutMs,
        },
        () => {
          const cert = socket.getPeerCertificate();
          const san = typeof cert?.subjectaltname === "string"
            ? cert.subjectaltname
            : undefined;
          socket.end();
          finish(parseTlsSan(san, domain));
        }
      );

      socket.on("timeout", () => {
        warnings.push("TLS: zaman aşımı");
        socket.destroy();
        finish([]);
      });
      socket.on("error", (err: NodeJS.ErrnoException) => {
        if (!settled) warnings.push(`TLS: ${err.code ?? err.message}`);
        socket.destroy();
        finish([]);
      });
    } catch {
      finish([]);
    }
  });
}
