import dns from "node:dns/promises";
import { GENERIC_DMARC_MAILBOXES, GENERIC_SPF_INCLUDES } from "../constants.js";
import { uniqueSorted } from "../utils.js";

export interface DnsSignals {
  dnsVerifications: string[];
  spfIncludes: string[];
  dmarcTargets: string[];
}

/** Answers meaning "there is no such record", as opposed to a failed lookup. */
const NO_RECORD = new Set(["ENOTFOUND", "ENODATA"]);

export async function resolveTxtSafe(
  hostname: string,
  warnings: string[] = []
): Promise<string[]> {
  try {
    const records = await dns.resolveTxt(hostname);
    return records.map((chunks) => chunks.join(""));
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? "UNKNOWN";
    if (!NO_RECORD.has(code)) warnings.push(`DNS TXT ${hostname}: ${code}`);
    return [];
  }
}

export function parseDnsTxtRecords(
  rootTxt: string[],
  dmarcTxt: string[]
): DnsSignals {
  const dnsVerifications: string[] = [];
  const spfIncludes: string[] = [];
  const dmarcTargets: string[] = [];

  for (const txt of rootTxt) {
    const trimmed = txt.trim();

    // Microsoft writes either "MS=ms123" or "v=verifydomain MS=123".
    const msMatch = trimmed.match(/^v=verifydomain\s+ms=([^\s;]+)/i);
    if (msMatch) dnsVerifications.push(`ms=${msMatch[1]}`);

    const verMatch = trimmed.match(
      /^([a-z0-9_-]+-verification|ms)\s*=\s*([^\s;]+)/i
    );
    if (verMatch) {
      dnsVerifications.push(`${verMatch[1].toLowerCase()}=${verMatch[2]}`);
    }

    if (trimmed.toLowerCase().startsWith("v=spf1")) {
      for (const inc of trimmed.matchAll(/include:([^\s]+)/gi)) {
        const target = inc[1].toLowerCase();
        // Macros such as %{i} only appear in vendor-hosted records.
        if (!GENERIC_SPF_INCLUDES.has(target) && !target.includes("%{")) {
          spfIncludes.push(target);
        }
      }
    }
  }

  for (const txt of dmarcTxt) {
    for (const m of txt.matchAll(/\b(rua|ruf)=([^;\s]+)/gi)) {
      const addresses = m[2].split(",").map((a) => a.trim().toLowerCase());
      for (const addr of addresses) {
        const mailbox = addr.replace(/^mailto:/, "").replace(/!.*$/, "");
        if (addr.startsWith("mailto:") && !GENERIC_DMARC_MAILBOXES.has(mailbox)) {
          dmarcTargets.push(`${m[1].toLowerCase()}:mailto:${mailbox}`);
        }
      }
    }
  }

  return {
    dnsVerifications: uniqueSorted(dnsVerifications),
    spfIncludes: uniqueSorted(spfIncludes),
    dmarcTargets: uniqueSorted(dmarcTargets),
  };
}

export async function collectDnsSignals(
  domain: string,
  warnings: string[] = []
): Promise<DnsSignals> {
  const [rootTxt, dmarcTxt] = await Promise.all([
    resolveTxtSafe(domain, warnings),
    resolveTxtSafe(`_dmarc.${domain}`, warnings),
  ]);
  return parseDnsTxtRecords(rootTxt, dmarcTxt);
}
