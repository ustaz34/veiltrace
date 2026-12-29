import { resolveMx, resolveNs } from "node:dns/promises";
import {
  isGenericCdn,
  isSameOrSubdomain,
  isValidDomain,
  uniqueSorted,
} from "../utils.js";

const POLICY_SEGMENT =
  /^(?:[a-z]+[-_])?(?:privacy|terms|legal|imprint|impressum|gizlilik|kvkk|kullanim|datenschutz)[a-z_-]{0,24}(?:\.[a-z]+)?$/i;

const PLACEHOLDER_NAMES =
  /^(?:all rights reserved|(?:tüm|her) hakk|powered by|designed by|developed by|built (?:by|with)|theme|your company|company name|the authors?|the contributors|site name|copyright)/;

const PLACEHOLDER_HANDLES = new Set(["username", "site", "handle", "yoursite", "twitter", "x"]);

function decodeEntities(text: string): string {
  return text
    .replace(/&copy;|&#169;|&#xa9;/gi, "©")
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&(?:ndash|mdash);/gi, "-");
}

function metaContents(html: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const [tag] of html.matchAll(/<meta\b[^>]{0,1000}>/gi)) {
    const name = tag.match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i)?.[1];
    const content = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!name || !content) continue;
    const key = name.toLowerCase();
    found.set(key, [...(found.get(key) ?? []), content.trim()]);
  }
  return found;
}

/** Page text with one line per element, without scripts and styles. */
function visibleText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|template|noscript|svg)\b[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<head\b[\s\S]*?<\/head\s*>/gi, "")
      .replace(/<[^>]*>/g, "\n")
  );
}

/** True when the server sends an almost empty page that scripts fill in later. */
export function isScriptRendered(html: string): boolean {
  return (
    /<script\b/i.test(html) && visibleText(html).replace(/\s+/g, " ").trim().length < 80
  );
}

/**
 * Who the page says is behind it: "Made by X", "a product of X". Phrases that
 * usually name a hired agency ("designed by", "developed by") are left out.
 */
function credits(text: string): string[] {
  const patterns = [
    /\b(?:made|created|operated|owned|published|run)\s+by\s+([^\n|•·©]{2,60})/gi,
    /\b(?:product|project|service|brand|part)\s+(?:of|by)\s+([^\n|•·©]{2,60})/gi,
    /(?:^|\n)\s*(?:bir\s+)?([^\n|•·©]{2,60}?)\s+(?:tarafından\s+(?:yapıldı|yapılmıştır|hazırlandı|işletilmektedir)|(?:projesidir|ürünüdür|markasıdır|kuruluşudur))/gi,
  ];
  return patterns
    .flatMap((pattern) => [...text.matchAll(pattern)])
    .map((m) => m[1].toLocaleLowerCase("en").replace(/[.,!].*$/, "").trim())
    .filter((name) => /\p{L}{3}/u.test(name) && name.split(/\s+/).length <= 5)
    .map((name) => `credit:${name}`);
}

/** The name after "© 2026", which is usually the legal owner. */
function copyrightHolders(text: string): string[] {
  const holders: string[] = [];
  const pattern =
    /(?:©|\bcopyright\b(?=[\s©]*(?:\(c\))?\s*(?:©|(?:19|20)\d\d)))[\s©]*(?:\(c\))?\s*(?:(?:19|20)\d\d(?:\s*[-–—]\s*(?:(?:19|20)\d\d|present|now))?)?[\s,.:]*([^\n|•·©]{3,80})/gi;
  for (const [, raw] of text.matchAll(pattern)) {
    const name = raw
      .toLocaleLowerCase("en")
      .replace(/[\u0307®™;]/g, "")
      .replace(/\ball rights reserved.*$|tüm hakları.*$/, "")
      .replace(/,? licensed under.*$/, "")
      .replace(/^by\s+/, "")
      .replace(/\.\s.*$/, "")
      .replace(/[\s,.]+$/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (/\p{L}{3}/u.test(name) && !PLACEHOLDER_NAMES.test(name)) {
      holders.push(`holder:${name}`);
    }
  }
  return holders;
}

/**
 * Reads how the site names its own operator: contact mailboxes, policies kept
 * on another domain, social accounts and the copyright holder.
 */
export function extractSiteIdentity(html: string, selfDomain: string): string[] {
  const text = visibleText(html);
  const found = [...copyrightHolders(text), ...credits(text)];

  for (const [, address] of html.matchAll(
    /href\s*=\s*["']mailto:([^"'?\s]+@[a-z0-9.-]+\.[a-z]{2,})/gi
  )) {
    const mail = decodeURIComponentSafe(address).toLowerCase();
    if (!/@(?:example|domain|email|yourdomain)\./.test(mail)) found.push(`mail:${mail}`);
  }

  for (const [, href] of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["'](https?:\/\/[^"']+)["']/gi)) {
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      continue;
    }
    const host = url.hostname.replace(/^www\./, "");
    if (
      url.pathname.split("/").some((part) => POLICY_SEGMENT.test(part)) &&
      isValidDomain(host) &&
      !isSameOrSubdomain(host, selfDomain) &&
      !isGenericCdn(host)
    ) {
      found.push(`policy:${host}`);
    }
  }

  const metas = metaContents(html);
  for (const handle of metas.get("twitter:site") ?? []) {
    const clean = handle
      .toLowerCase()
      .replace(/^https?:\/\/(?:www\.)?(?:twitter|x)\.com\//, "")
      .replace(/^@/, "");
    if (/^[a-z0-9_]{2,15}$/.test(clean) && !PLACEHOLDER_HANDLES.has(clean)) {
      found.push(`social:x:${clean}`);
    }
  }
  for (const id of metas.get("fb:app_id") ?? []) {
    if (/^\d{8,}$/.test(id)) found.push(`social:fbapp:${id}`);
  }
  for (const id of (metas.get("fb:pages") ?? []).flatMap((v) => v.split(","))) {
    if (/^\d{8,}$/.test(id.trim())) found.push(`social:fbpage:${id.trim()}`);
  }

  return uniqueSorted(found);
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Cloudflare usually gives every domain in one account the same two name
 * servers, out of many possible pairs. Unrelated accounts can still match.
 */
function cloudflarePair(nameservers: string[]): string[] {
  const names = nameservers.map(
    (h) => h.toLowerCase().match(/^([a-z]+)\.ns\.cloudflare\.com\.?$/)?.[1]
  );
  return names.length === 2 && names.every(Boolean)
    ? [`nspair:cloudflare:${names.sort().join("+")}`]
    : [];
}

/** Name and mail servers outside the site's own domain and the big providers. */
export function parseInfraHosts(
  nameservers: string[],
  mailServers: string[],
  selfDomain: string
): string[] {
  const keep = (kind: string, hosts: string[]) =>
    hosts
      .map((h) => h.toLowerCase().replace(/\.$/, ""))
      .filter(
        (h) => isValidDomain(h) && !isSameOrSubdomain(h, selfDomain) && !isGenericCdn(h)
      )
      .map((h) => `${kind}:${h}`);
  return uniqueSorted([
    ...keep("ns", nameservers),
    ...keep("mx", mailServers),
    ...cloudflarePair(nameservers),
  ]);
}

export async function collectInfraHosts(domain: string): Promise<string[]> {
  const [ns, mx] = await Promise.all([
    resolveNs(domain).catch(() => []),
    resolveMx(domain).catch(() => []),
  ]);
  return parseInfraHosts(ns, mx.map((r) => r.exchange), domain);
}
