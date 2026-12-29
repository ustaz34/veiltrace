import { resolveMx, resolveNs } from "node:dns/promises";
import { attributeOf, tagsOf } from "../html.js";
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
  for (const tag of tagsOf(html, "meta")) {
    const name = attributeOf(tag, "name") ?? attributeOf(tag, "property");
    const content = attributeOf(tag, "content");
    if (!name || !content) continue;
    const key = name.toLowerCase();
    found.set(key, [...(found.get(key) ?? []), content.trim()]);
  }
  return found;
}

/** Removes everything between two markers in one pass over the text. */
function dropBetween(html: string, open: RegExp, close: (m: RegExpExecArray) => string): string {
  const lower = html.toLowerCase();
  let out = "";
  let from = 0;
  open.lastIndex = 0;
  for (let m = open.exec(lower); m; m = open.exec(lower)) {
    out += `${html.slice(from, m.index)}\n`;
    const end = lower.indexOf(close(m), open.lastIndex);
    if (end === -1) return out;
    from = end + close(m).length;
    open.lastIndex = from;
  }
  return out + html.slice(from);
}

/**
 * Page text, one trimmed line per element, without scripts and styles. Pages
 * are untrusted and large, so every step here takes linear time.
 */
function textLines(html: string): string[] {
  const noComments = dropBetween(html, /<!--/g, () => "-->");
  const noCode = dropBetween(
    noComments,
    /<(head|script|style|template|noscript|svg)\b/g,
    (m) => `</${m[1]}`
  );
  return decodeEntities(noCode.replace(/<[^<>]*>/g, "\n"))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** True when the server sends an almost empty page that scripts fill in later. */
export function isScriptRendered(html: string): boolean {
  return (
    /<script\b/i.test(html) && textLines(html).join(" ").length < 80
  );
}

/**
 * Who the page says is behind it: "Made by X", "a product of X". Phrases that
 * usually name a hired agency ("designed by", "developed by") are left out.
 */
function credits(lines: string[]): string[] {
  const patterns = [
    /\b(?:made|created|operated|owned|published|run) by (.{2,60})/i,
    /\b(?:product|project|service|brand|part) (?:of|by) (.{2,60})/i,
    /^(?:bir )?(.{2,60}?) (?:tarafından (?:yapıldı|yapılmıştır|hazırlandı|işletilmektedir)|projesidir|ürünüdür|markasıdır|kuruluşudur)/i,
  ];
  // Credits are short; "made by" inside an article sentence is not one.
  const short = lines.filter((line) => line.length <= 120);
  return patterns
    .flatMap((pattern) => short.map((line, i) => {
      const next = short[i + 1] ?? "";
      // "Made by <a>Acme</a>" is split over two lines.
      return (/ by$/i.test(line) ? `${line} ${next}` : line).match(pattern)?.[1];
    }))
    .filter((name): name is string => name !== undefined)
    .map((name) => name.toLocaleLowerCase("en").replace(/[.,!|•·©].*$/, "").trim())
    .filter((name) => /\p{L}{3}/u.test(name) && name.split(" ").length <= 5)
    .map((name) => `credit:${name}`);
}

/** The name after "© 2026", which is usually the legal owner. */
function copyrightHolders(lines: string[]): string[] {
  const text = lines
    .flatMap((line, i) => {
      if (!/©|copyright/i.test(line)) return [];
      // "© 2026 <a>Acme</a>" is split: the name is one or two lines further on.
      let whole = line;
      for (let next = i + 1; next <= i + 2; next++) {
        if (/\p{L}{3}/u.test(whole.replace(/copyright/gi, ""))) break;
        whole += ` ${lines[next] ?? ""}`;
      }
      return [whole];
    })
    .slice(0, 100)
    .map((line) => line.replace(/(?:© ?)+/g, "© ").slice(0, 300))
    .join("\n");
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
  const lines = textLines(html);
  const found = [...copyrightHolders(lines), ...credits(lines)];

  const hrefs = tagsOf(html, "a")
    .map((tag) => attributeOf(tag, "href"))
    .filter((href): href is string => href !== undefined);

  for (const href of hrefs) {
    const address = href.match(/^mailto:([^?\s]{1,100})/i)?.[1];
    if (!address) continue;
    const mail = decodeURIComponentSafe(address).toLowerCase();
    if (
      /^[^@\s]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(mail) &&
      !/@(?:example|domain|email|yourdomain)\./.test(mail)
    ) {
      found.push(`mail:${mail}`);
    }
  }

  for (const href of hrefs) {
    if (!/^https?:\/\//i.test(href)) continue;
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
 * servers, out of many possible pairs. In the benchmark 28 of 39 related pairs
 * shared theirs and none of 1339 unrelated ones did, but a chance match is possible.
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
