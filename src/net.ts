import { lookup } from "node:dns/promises";
import {
  BlockList,
  getDefaultAutoSelectFamilyAttemptTimeout,
  isIP,
  setDefaultAutoSelectFamilyAttemptTimeout,
} from "node:net";
import { isValidDomain } from "./utils.js";

const MAX_REDIRECTS = 5;

// Node gives each address of a host 250 ms, which distant servers can exceed.
setDefaultAutoSelectFamilyAttemptTimeout(
  Math.max(getDefaultAutoSelectFamilyAttemptTimeout(), 2_500)
);

const PRIVATE = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  PRIVATE.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) {
  PRIVATE.addSubnet(address, prefix, "ipv6");
}

export class BlockedHostError extends Error {}

export function isPrivateAddress(address: string): boolean {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  const ip = mapped ?? address;
  return PRIVATE.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
}

/**
 * Refuses hosts that are not public DNS names or that resolve to a private
 * address, so a scanned site cannot steer requests into the local network.
 */
export async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!isValidDomain(host)) {
    throw new BlockedHostError(`İzin verilmeyen adres: ${hostname}`);
  }
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    return; // Unresolvable: the request itself will report the failure.
  }
  if (addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new BlockedHostError(`Özel ağ adresine çözülüyor: ${hostname}`);
  }
}

export interface SafeFetchOptions {
  timeoutMs: number;
  userAgent: string;
  maxBytes: number;
  accept?: string;
}

export interface SafeResponse {
  ok: boolean;
  status: number;
  url: string;
  headers: Headers;
  body: Uint8Array;
  truncated: boolean;
  text(): string;
}

async function readBody(
  res: Response,
  maxBytes: number
): Promise<{ body: Uint8Array; truncated: boolean }> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  const reader = res.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    const room = maxBytes - size;
    if (value.byteLength > room) {
      chunks.push(value.subarray(0, room));
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
    size += value.byteLength;
  }
  return { body: Buffer.concat(chunks), truncated };
}

/** GET with a byte limit, an overall timeout and a host check on every redirect. */
export async function safeFetch(
  input: string,
  options: SafeFetchOptions
): Promise<SafeResponse> {
  const signal = AbortSignal.timeout(options.timeoutMs);
  let url = new URL(input);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new BlockedHostError(`İzin verilmeyen protokol: ${url.protocol}`);
    }
    await assertPublicHost(url.hostname);

    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: {
        "user-agent": options.userAgent,
        accept: options.accept ?? "*/*",
      },
    });

    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      url = new URL(location, url);
      continue;
    }

    const { body, truncated } = await readBody(res, options.maxBytes);
    return {
      ok: res.ok,
      status: res.status,
      url: url.toString(),
      headers: res.headers,
      body,
      truncated,
      text: () => new TextDecoder().decode(body),
    };
  }
  throw new Error(`${MAX_REDIRECTS} yönlendirmeden sonra vazgeçildi`);
}

export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause as NodeJS.ErrnoException | undefined;
  return cause?.code ?? cause?.message ?? err.message;
}
