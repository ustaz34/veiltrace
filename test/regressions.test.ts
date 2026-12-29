import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { afterEach } from "node:test";
import {
  analyzeDomain,
  analyzeOfflineFixture,
  buildClusters,
  classifyResponse,
  compareCorpus,
  extractMetaVerifications,
  extractSiteIdentity,
  extractTelemetryIds,
  fetchWaybackDeletedTraces,
  generateHtmlReport,
  handleMcpRequest,
  isPrivateAddress,
  isScriptRendered,
  isValidDomain,
  mapLimit,
  normalizeDomain,
  parseDnsTxtRecords,
  parseTlsSan,
  registrableDomain,
  resolveFaviconUrl,
  safeFetch,
  type OfflineDomainFixture,
} from "../src/index.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function mockFetch(answer: (url: string) => Response): string[] {
  const seen: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    seen.push(String(input));
    return answer(String(input));
  }) as typeof fetch;
  return seen;
}

function compare(
  fixtures: Array<Partial<OfflineDomainFixture>>,
  useIdf = false
) {
  const profiles = fixtures.map((f, i) =>
    analyzeOfflineFixture({ domain: `site${i}.example`, ...f })
  );
  const reports = compareCorpus(profiles, { useIdf });
  return { profiles, reports, clustering: buildClusters(profiles, reports) };
}

const same = (f: Partial<OfflineDomainFixture>, n = 2) =>
  Array.from({ length: n }, () => ({ ...f }));

// Unrelated sites must not be linked

test("two default Next.js sites are not linked", () => {
  const { reports, clustering } = compare(
    same({
      headers: {
        "x-powered-by": "Next.js",
        "x-nextjs-cache": "HIT",
        "x-nextjs-prerender": "1",
      },
      faviconContent: "the default framework favicon",
    })
  );
  assert.equal(clustering.clusters.length, 0);
  assert.deepEqual(reports[0].evidence.map((e) => e.key), ["faviconHashes"]);
});

test("a public API or a DMARC vendor mailbox is not a trace", () => {
  const { reports } = compare(
    same({
      bundles: { "a.js": 'fetch("https://api.mapbox.com/v4")' },
      dmarcTxt: ["v=DMARC1; rua=mailto:dmarc_rua@emaildefense.proofpoint.com"],
    })
  );
  assert.equal(reports[0].score, 0);
});

test("supporting evidence alone never reaches the cluster threshold", () => {
  const { reports, clustering } = compare(
    same({
      bundles: { "a.js": 'fetch("https://api.unlisted-vendor.example/v1")' },
      headers: { "content-security-policy": "img-src https://a.vendor1.example https://b.vendor2.example" },
      faviconContent: "same template favicon",
    })
  );
  assert.equal(reports[0].score, 29);
  assert.equal(reports[0].capped, true);
  assert.equal(clustering.clusters.length, 0);
});

test("a shared hosting certificate is ignored", () => {
  const names = Array.from({ length: 12 }, (_, i) => `DNS:customer${i}.com`);
  assert.deepEqual(parseTlsSan(names.join(", "), "customer0.com"), []);
});

test("a certificate token placed by a CDN does not link its customers", () => {
  const { reports, clustering } = compare(
    same({ rootTxt: ["globalsign-domain-verification=SAME"] })
  );
  assert.equal(reports[0].score, 29);
  assert.equal(clustering.clusters.length, 0);
});

test("documentation placeholders and ambiguous keys are not account IDs", () => {
  assert.deepEqual(extractTelemetryIds("GTM-XXXXXXX G-XXXXXXXXXX"), []);
  assert.deepEqual(extractTelemetryIds('{projectId:"my-sanity-app"}'), []);
  assert.deepEqual(extractTelemetryIds('{app_id:"abcd1234"}'), []);
});

// Related sites must be linked

test("a trace deleted on one site and live on the other links them", () => {
  const { reports } = compare([
    { historicalHtml: "GTM-ABC1234" },
    { html: "GTM-ABC1234" },
  ]);
  assert.equal(reports[0].score, 40);
  assert.equal(reports[0].evidence[0].key, "waybackDeletedTraces");
});

test("one certificate that names both sites links them", () => {
  const tlsSanRaw = "DNS:site0.example, DNS:site1.example";
  const { reports } = compare([{ tlsSanRaw }, { tlsSanRaw }]);
  assert.equal(reports[0].score, 30);
  assert.deepEqual(reports[0].evidence[0].sharedValues, [
    "site0.example + site1.example",
  ]);
});

test("a mailbox kept on the other site's domain links them", () => {
  const { reports } = compare([
    { dmarcTxt: ["v=DMARC1; rua=mailto:dmarc@site1.example"] },
    {},
  ]);
  assert.equal(reports[0].score, 40);
});

test("IDF keeps account IDs that the whole list shares", () => {
  const network = same(
    { rootTxt: ["google-site-verification=SAME"], html: "GTM-ABC1234" },
    3
  );
  const { reports, clustering } = compare(network, true);
  assert.equal(reports[0].score, 95);
  assert.equal(clustering.clusters[0].domains.length, 3);
});

test("standard Clarity snippet, meta tokens and both Microsoft TXT forms are read", () => {
  assert.deepEqual(
    extractTelemetryIds('(window,document,"clarity","script","abcdefghij");'),
    ["clarity:abcdefghij"]
  );
  assert.deepEqual(
    extractMetaVerifications('<meta content="TOKEN" name="google-site-verification">'),
    ["meta:google-site-verification=TOKEN"]
  );
  assert.deepEqual(
    parseDnsTxtRecords(["MS=ms123", "v=verifydomain MS=456"], []).dnsVerifications,
    ["ms=456", "ms=ms123"]
  );
});

test("favicon link is found whatever the attribute order", () => {
  assert.equal(
    resolveFaviconUrl('<link href="/i.png" rel="shortcut icon">', "https://a.example/"),
    "https://a.example/i.png"
  );
});

// Unread pages must be reported as unread

test("a challenge page yields no page signals and no conclusion", async () => {
  mockFetch(
    () =>
      new Response("<title>Just a moment...</title>GTM-ABC1234", {
        status: 403,
        headers: { "x-custom-edge-thing": "1", "content-type": "text/html" },
      })
  );
  const options = { scanSilentSignals: false };
  const profiles = [
    await analyzeDomain("a.invalid", options),
    await analyzeDomain("b.invalid", options),
  ];
  assert.equal(profiles[0].status, "blocked");
  assert.deepEqual(profiles[0].signals.telemetryIds, []);
  assert.deepEqual(profiles[0].signals.customHeaderSignature, []);

  const reports = compareCorpus(profiles);
  assert.equal(reports[0].verdict, "YETERSIZ_VERI");
  const { isolatedDomains, inconclusiveDomains } = buildClusters(profiles, reports);
  assert.deepEqual(isolatedDomains, []);
  assert.deepEqual(inconclusiveDomains, ["a.invalid", "b.invalid"]);
});

test("classifyResponse separates pages, challenges and errors", () => {
  assert.equal(classifyResponse(200, new Headers(), "<title>Shop</title>"), "ok");
  assert.equal(classifyResponse(200, new Headers(), "<title>Just a moment...</title>"), "blocked");
  assert.equal(classifyResponse(500, new Headers(), ""), "http_error");
});

test("two domains parked on one page do not inherit its signals", async () => {
  mockFetch((url) =>
    url.includes("parking.example")
      ? new Response("GTM-ABC1234")
      : new Response(null, {
          status: 302,
          headers: { location: "https://parking.example/lander" },
        })
  );
  const options = { scanSilentSignals: false };
  const profiles = [
    await analyzeDomain("a.invalid", options),
    await analyzeDomain("b.invalid", options),
  ];
  assert.equal(profiles[0].status, "redirected");
  assert.deepEqual(profiles[0].signals.telemetryIds, []);
  assert.equal(buildClusters(profiles, compareCorpus(profiles)).clusters.length, 0);
});

test("a domain that forwards to another scanned domain is linked to it", async () => {
  mockFetch((url) =>
    url.includes("old.invalid")
      ? new Response(null, { status: 301, headers: { location: "https://www.new.invalid/" } })
      : new Response("<title>New</title>")
  );
  const options = { scanSilentSignals: false };
  const profiles = [
    await analyzeDomain("old.invalid", options),
    await analyzeDomain("new.invalid", options),
  ];
  const [report] = compareCorpus(profiles);
  assert.equal(report.score, 45);
  assert.deepEqual(report.evidence[0].sharedValues, ["old.invalid -> new.invalid"]);
});

// A scanned site is untrusted

test("report never lets scanned values become markup", () => {
  const payload = '<img src=x onerror=alert(1)></script><script>alert(2)</script><!--';
  const { profiles, reports, clustering } = compare(
    same({ securityTxt: `Contact: ${payload}` })
  );
  const html = generateHtmlReport(profiles, reports, clustering, payload);
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes("<!--"));
  assert.equal(html.match(/<script/g)?.length, 2);
  assert.ok(!/\.innerHTML|insertAdjacentHTML/.test(html));
  assert.match(html, /default-src 'none'; script-src 'sha256-/);
});

test("terminal control characters are removed from signals", () => {
  const { profiles } = compare([{ securityTxt: "Contact: a\u001b[2Jb\u202ec" }]);
  assert.deepEqual(profiles[0].signals.securityTxtSignals, ["sectxt:contact:a[2jbc"]);
});

test("internal addresses are refused, also after a redirect", async () => {
  for (const bad of ["localhost", "127.0.0.1", "router.local", "a", "169.254.169.254"]) {
    assert.equal(isValidDomain(bad), false, bad);
  }
  for (const ip of ["10.1.2.3", "::1", "::ffff:192.168.0.1", "fd00::1", "169.254.169.254"]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  assert.equal(isPrivateAddress("1.1.1.1"), false);

  const seen = mockFetch(
    () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } })
  );
  await assert.rejects(
    safeFetch("https://a.invalid/", { timeoutMs: 1000, userAgent: "t", maxBytes: 10 })
  );
  assert.equal(seen.length, 1);
});

test("response bodies are cut at the byte limit", async () => {
  mockFetch(() => new Response("x".repeat(5000)));
  const res = await safeFetch("https://a.invalid/", {
    timeoutMs: 1000,
    userAgent: "t",
    maxBytes: 100,
  });
  assert.equal(res.body.byteLength, 100);
  assert.equal(res.truncated, true);
});

// Plumbing

test("mapLimit keeps order and never exceeds its limit", async () => {
  let running = 0;
  let peak = 0;
  const out = await mapLimit([5, 1, 3, 2, 4], 2, async (n) => {
    peak = Math.max(peak, ++running);
    await new Promise((done) => setTimeout(done, n));
    running--;
    return n * 10;
  });
  assert.deepEqual(out, [50, 10, 30, 20, 40]);
  assert.equal(peak, 2);
});

test("domains are normalised", () => {
  assert.equal(normalizeDomain("https://www.Site.example:8443/a?b"), "site.example");
  assert.equal(normalizeDomain("örnek.com"), "xn--rnek-4qa.com");
  assert.equal(registrableDomain("shop.firma.com.tr"), "firma.com.tr");
  assert.equal(registrableDomain("a.b.example.com"), "example.com");
});

test("the command works through the symlink that npm installs", { skip: process.platform === "win32" }, () => {
  const link = join(mkdtempSync(join(tmpdir(), "veiltrace-")), "veiltrace");
  symlinkSync(resolve("src/cli.ts"), link);
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ["--import", "tsx", link, ...args], { encoding: "utf8" });
  assert.match(run("--version").stdout, /^\d+\.\d+\.\d+\n$/);
  const single = run("www.a.example", "a.example");
  assert.equal(single.status, 1);
  assert.match(single.stderr, /iki farklı alan adı/);
  assert.equal(run("--no-such-flag").status, 1);
});

test("MCP ignores notifications and reports tool failures as results", async () => {
  assert.equal(
    await handleMcpRequest({ jsonrpc: "2.0", method: "notifications/cancelled" }),
    null
  );
  const res = await handleMcpRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "veiltrace_analyze_domain", arguments: { domain: "127.0.0.1" } },
  });
  assert.equal((res?.result as { isError: boolean }).isError, true);
});

test("a refusing archive is asked once, then skipped", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const seen = mockFetch(() => new Response("", { status: 429 }));
  const pending = Promise.all(
    ["a.invalid", "b.invalid", "c.invalid"].map((d) =>
      fetchWaybackDeletedTraces(d, [], [])
    )
  );
  let settled = false;
  void pending.then(() => (settled = true));
  while (!settled) {
    await new Promise((done) => setImmediate(done));
    t.mock.timers.tick(1_000);
  }
  const results = await pending;
  assert.equal(seen.length, 3);
  assert.match(results[0].warning ?? "", /429/);
  assert.match(results[2].warning ?? "", /atlandı/);
});

test("history follows the archive to the nearest copy and reports what is gone", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 3_600_000 });
  const copy = "https://web.archive.org/web/20260101000000id_/https://www.a.invalid/";
  const seen = mockFetch((url) =>
    url === copy
      ? new Response("GTM-OLD1234 GTM-NEW1234")
      : new Response(null, { status: 302, headers: { location: copy } })
  );
  const result = await fetchWaybackDeletedTraces("a.invalid", ["gtm:GTM-NEW1234"], []);
  assert.deepEqual(result, {
    snapshot: "20260101000000",
    traces: ["wayback:gtm:GTM-OLD1234"],
  });
  assert.match(seen[0], /\/web\/\d{8}id_\/https:\/\/a\.invalid\/$/);
});

test("operator details on the page are read and linked", () => {
  const html = `<meta name="twitter:site" content="@AcmeLabs">
    <a href="mailto:Info@acme.example.org?subject=x">mail</a>
    <a class="x" href="https://www.acme-legal.org/privacy-policy">privacy</a>
    <a href="https://policies.google.com/privacy">Google</a>
    <a href="https://t.example.net/acmeprivacy">social</a> report copyright infringement here
    <footer>&copy; 2019-2026 <a href="/">Acme Labs Inc.</a> All rights reserved.</footer>
    <p>© <b>2026</b> <i>Other Works</i> <a>GitHub</a></p>`;
  assert.deepEqual(extractSiteIdentity(html, "a.example"), [
    "holder:acme labs inc",
    "holder:other works",
    "mail:info@acme.example.org",
    "policy:acme-legal.org",
    "social:x:acmelabs",
  ]);
  assert.equal(compare(same({ html: "© 2026 Acme Labs" })).reports[0].score, 35);
  assert.equal(compare(same({ html: "© 2026 Acme" })).reports[0].score, 29);
  assert.equal(compare(same({ html: "© 2026 All rights reserved" })).reports[0].score, 0);
});

test("a policy on the other site links them, a mail server only supports it", () => {
  const policy = compare([
    { html: '<a href="https://site1.example/legal/privacy">p</a>' },
    {},
  ]);
  assert.equal(policy.reports[0].score, 35);
  const mail = compare([{ mailServers: ["mx.site1.example"] }, {}]);
  assert.equal(mail.reports[0].score, 29);
  assert.equal(mail.reports[0].evidence[0].strength, "supporting");
  const provider = compare(same({ nameservers: ["ns1.some-host.example"] }));
  assert.equal(provider.reports[0].score, 0);
});

test("an unreachable archive is given up after two sites", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() + 7_200_000 });
  const seen = mockFetch(() => {
    throw new TypeError("fetch failed");
  });
  const pending = Promise.all(
    ["a.invalid", "b.invalid", "c.invalid"].map((d) => fetchWaybackDeletedTraces(d, [], []))
  );
  let settled = false;
  void pending.then(() => (settled = true));
  while (!settled) {
    await new Promise((done) => setImmediate(done));
    t.mock.timers.tick(1_000);
  }
  const results = await pending;
  assert.equal(seen.length, 6);
  assert.match(results[2].warning ?? "", /atlandı/);
});

test("a site that names the other as its maker is linked to it", () => {
  const { reports } = compare([
    { domain: "game.example", html: '<p id="credit">Made by Acmeworks</p>' },
    { domain: "acmeworks.example" },
  ]);
  assert.equal(reports[0].score, 35);
  assert.deepEqual(reports[0].evidence[0].sharedValues, [
    "credit:acmeworks -> acmeworks.example",
  ]);
  const turkish = compare([
    { domain: "game.example", html: "<p>Acmeworks tarafından yapıldı</p>" },
    { domain: "acmeworks.example" },
  ]);
  assert.equal(turkish.reports[0].score, 35);
  const agency = compare(same({ html: "<p>Made by Some Agency</p>" }));
  assert.equal(agency.clustering.clusters.length, 0);
});

test("one Cloudflare name server pair makes a possible link", () => {
  const pair = ["zoe.ns.cloudflare.com", "abe.ns.cloudflare.com"];
  const { reports } = compare([
    { nameservers: pair },
    { nameservers: [...pair].reverse() },
  ]);
  assert.equal(reports[0].score, 30);
  assert.deepEqual(reports[0].evidence[0].sharedValues, ["nspair:cloudflare:abe+zoe"]);
});

test("an archived copy from years ago is not taken for this owner", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 30 * 86_400_000 });
  const copy = "https://web.archive.org/web/20190101000000id_/http://a.invalid/";
  mockFetch((url) =>
    url === copy
      ? new Response("GTM-OLD1234")
      : new Response(null, { status: 302, headers: { location: copy } })
  );
  const result = await fetchWaybackDeletedTraces("a.invalid", [], []);
  assert.deepEqual(result.traces, []);
  assert.match(result.warning ?? "", /2019/);
});

test("a page filled in by scripts is recognised", () => {
  assert.equal(isScriptRendered('<head><title>A title</title></head><div id="app"></div><script src="/m.js"></script>'), true);
  assert.equal(isScriptRendered(`<p>${"word ".repeat(40)}</p><script></script>`), false);
});

test("huge or hostile pages are read in reasonable time", () => {
  const size = 1_000_000;
  const pages = [
    "\n".repeat(size),
    "<div>\n  ".repeat(size / 8),
    "<!--".repeat(size / 4),
    "<script ".repeat(size / 8),
    "<".repeat(size),
    "© ".repeat(size / 2),
    "made by ".repeat(size / 8),
    '<a href="mailto:'.repeat(size / 16),
    "<a ".repeat(size / 3),
    "<meta ".repeat(size / 6),
  ];
  for (const page of pages) {
    const started = performance.now();
    extractSiteIdentity(page, "a.example");
    extractMetaVerifications(page);
    const ms = Math.round(performance.now() - started);
    assert.ok(ms < 3_000, `${JSON.stringify(page.slice(0, 16))} took ${ms} ms`);
  }
});
