import {
  GENERIC_REPORTING_SUFFIXES,
  NOISE_HEADERS,
  NOISE_HEADER_PREFIXES,
} from "../constants.js";
import { isGenericCdn, isSameOrSubdomain, uniqueSorted } from "../utils.js";

export function extractCspCustomDomains(
  cspHeader: string | null,
  selfDomain?: string
): string[] {
  if (!cspHeader) return [];
  const tokens = cspHeader.split(/[\s;]+/);
  const hosts: string[] = [];

  for (const raw of tokens) {
    const token = raw.replace(/^['"]|['"]$/g, "").trim();
    if (!token || token.startsWith("nonce-") || token.startsWith("sha256-")) {
      continue;
    }

    const match = token.match(
      /^(?:https?:\/\/|wss?:\/\/)?(\*?\.[a-z0-9.-]+\.[a-z]{2,}|[a-z0-9.-]+\.[a-z]{2,})(?::\d+)?(?:\/.*)?$/i
    );
    if (!match) continue;

    const host = match[1].toLowerCase().replace(/^\*\./, "");
    if (selfDomain && isSameOrSubdomain(host, selfDomain)) continue;
    if (!isGenericCdn(host)) {
      hosts.push(host);
    }
  }
  return uniqueSorted(hosts);
}

const VERIFICATION_METAS = new Set([
  "google-site-verification",
  "facebook-domain-verification",
  "yandex-verification",
  "msvalidate.01",
  "p:domain_verify",
]);

/** Reads webmaster verification tokens from <meta> tags, whatever the attribute order. */
export function extractMetaVerifications(html: string): string[] {
  const found: string[] = [];
  for (const [tag] of html.matchAll(/<meta\b[^>]{0,1000}>/gi)) {
    const name = tag.match(/\bname\s*=\s*["']([^"']+)["']/i)?.[1].toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1].trim();
    if (name && content && VERIFICATION_METAS.has(name)) {
      found.push(`meta:${name}=${content}`);
    }
  }
  return uniqueSorted(found);
}

/** Documentation placeholders such as GTM-XXXXXXX or G-0000000000. */
function isPlaceholder(value: string): boolean {
  return /^(?:GTM|G|UA)-(.)\1+(?:-\d+)?$/.test(value);
}

export function extractTelemetryIds(content: string): string[] {
  if (!content) return [];
  const found: string[] = [];
  const patterns: Array<{
    prefix: string;
    regex: RegExp;
    /** The pattern alone is ambiguous, so the vendor must also be mentioned. */
    requires?: RegExp;
  }> = [
    { prefix: "gtm", regex: /\b(GTM-[A-Z0-9]{6,10})\b/g },
    { prefix: "ga4", regex: /\b(G-[A-Z0-9]{8,12})\b/g },
    { prefix: "ua", regex: /\b(UA-\d{4,10}-\d{1,4})\b/g },
    { prefix: "clarity", regex: /clarity\.ms\/tag\/([a-z0-9]{8,12})/gi },
    {
      // Microsoft's standard snippet passes the ID as the last argument.
      prefix: "clarity",
      regex: /["']clarity["']\s*,\s*["']script["']\s*,\s*["']([a-z0-9]{8,12})["']/gi,
    },
    { prefix: "posthog", regex: /\b(phc_[A-Za-z0-9]{20,60})\b/g },
    {
      prefix: "sentry",
      regex: /https:\/\/([a-f0-9]{32})@[a-z0-9.-]+\.sentry\.io\/(\d+)/gi,
    },
    { prefix: "supabase", regex: /https:\/\/([a-z]{20})\.supabase\.co/gi },
    {
      prefix: "firebase_sender",
      regex: /["']?messagingSenderId["']?\s*[:=]\s*["'](\d{10,14})["']/gi,
    },
    {
      prefix: "firebase_project",
      regex: /["']?projectId["']?\s*[:=]\s*["']([a-z0-9-]{4,30})["']/gi,
      requires: /firebaseapp\.com|messagingSenderId/i,
    },
    {
      prefix: "crisp",
      regex: /CRISP_WEBSITE_ID\s*=\s*["']([0-9a-f-]{36})["']/gi,
    },
    {
      prefix: "intercom",
      regex: /app_id["']?\s*[:=]\s*["']([a-z0-9]{8})["']/gi,
      requires: /intercom/i,
    },
    { prefix: "stripe_pk", regex: /\b(pk_live_[A-Za-z0-9]{20,})\b/g },
    {
      prefix: "cf_beacon",
      regex: /"token"\s*:\s*"([a-f0-9]{32})"/gi,
      requires: /cloudflareinsights|cf-beacon/i,
    },
  ];

  for (const { prefix, regex, requires } of patterns) {
    if (requires && !requires.test(content)) continue;
    for (const match of content.matchAll(regex)) {
      const value = match[2] ? `${match[1]}/${match[2]}` : match[1];
      if (value && !isPlaceholder(value)) found.push(`${prefix}:${value}`);
    }
  }
  return uniqueSorted(found);
}

export function extractReportingEndpoints(headers: Headers): string[] {
  const raw = [
    headers.get("reporting-endpoints") ?? "",
    headers.get("report-to") ?? "",
  ].join(" ");

  const urls = [...raw.matchAll(/https?:\/\/[^\s"',;>]+/gi)]
    .map((m) => m[0].toLowerCase())
    .filter((url) => {
      const host = url.replace(/^https?:\/\//, "").replace(/[/:?].*$/, "");
      return !GENERIC_REPORTING_SUFFIXES.some(
        (suffix) => host === suffix || host.endsWith(`.${suffix}`)
      );
    });
  return uniqueSorted(urls);
}

export function extractCustomHeaderSignature(headers: Headers): string[] {
  const interesting: string[] = [];
  for (const [key, value] of headers.entries()) {
    const k = key.toLowerCase();
    if (NOISE_HEADERS.has(k)) continue;
    if (
      k.startsWith("x-") &&
      !NOISE_HEADER_PREFIXES.some((prefix) => k.startsWith(prefix))
    ) {
      interesting.push(`hdr:${k}`);
    } else if (k === "permissions-policy" && value.split(",").length > 4) {
      // Shorter policies are copied from every hardening guide.
      interesting.push(`perm:${value.toLowerCase().trim()}`);
    }
  }
  return uniqueSorted(interesting);
}
