import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import {
  analyzeOfflineFixture,
  buildClusters,
  compareCorpus,
  discoverSameOriginBundles,
  extractBundleGhostConstants,
  extractCspCustomDomains,
  extractDeletedHistoricalTraces,
  extractTelemetryIds,
  generateHtmlReport,
  handleMcpRequest,
  hashFaviconBytes,
  parseDnsTxtRecords,
  parseDomainListText,
  parseSecurityTxt,
  parseTlsSan,
  type OfflineScenarioFixture,
} from "../src/index.js";

test("parseDnsTxtRecords extracts verifications, DMARC targets and filters generic SPF", () => {
  const result = parseDnsTxtRecords(
    [
      "google-site-verification=ABC123TOKEN",
      "v=spf1 include:_spf.google.com include:spf.custom-ops.example ~all",
    ],
    ["v=DMARC1; p=reject; rua=mailto:sec@ops.example,mailto:audit@ops.example"]
  );

  assert.deepEqual(result.dnsVerifications, [
    "google-site-verification=ABC123TOKEN",
  ]);
  assert.deepEqual(result.spfIncludes, ["spf.custom-ops.example"]);
  assert.deepEqual(result.dmarcTargets, [
    "rua:mailto:audit@ops.example",
    "rua:mailto:sec@ops.example",
  ]);
});

test("extractCspCustomDomains removes generic CDNs and self domain", () => {
  const csp =
    "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net https://assets.novapay.example; connect-src https://staging.internal-ops.example";
  assert.deepEqual(extractCspCustomDomains(csp, "novapay.example"), [
    "staging.internal-ops.example",
  ]);
});

test("extractTelemetryIds captures SaaS and analytics identifiers", () => {
  const snippet = `
    const ph = "phc_1234567890ABCDEFGHIJ123456";
    const gtm = "GTM-ABCD123";
    const sentry = "https://0123456789abcdef0123456789abcdef@o123.ingest.sentry.io/45678";
  `;
  assert.deepEqual(extractTelemetryIds(snippet), [
    "gtm:GTM-ABCD123",
    "posthog:phc_1234567890ABCDEFGHIJ123456",
    "sentry:0123456789abcdef0123456789abcdef/45678",
  ]);
});

test("discoverSameOriginBundles prioritizes entry chunks and ignores third-party scripts", () => {
  const html = `
    <script src="https://cdn.jsdelivr.net/npm/lib.js"></script>
    <script src="/assets/vendor-999.js"></script>
    <script type="module" src="/assets/index-a1b2c3.js"></script>
    <link rel="modulepreload" href="/_next/static/chunks/main-777.js">
  `;
  const { selected, totalDiscovered } = discoverSameOriginBundles(
    html,
    "https://target.example/",
    2
  );

  assert.equal(totalDiscovered, 3);
  assert.deepEqual(selected, [
    "https://target.example/_next/static/chunks/main-777.js",
    "https://target.example/assets/index-a1b2c3.js",
  ]);
});

test("extractBundleGhostConstants detects S3 buckets, staging APIs and sourcemaps", () => {
  const js = `
    const api = "https://staging-api.secret-ops.example/v2/login";
    const cdn = "https://fonts.googleapis.com/css2";
    const bucket = "https://acme-private-assets.s3.eu-central-1.amazonaws.com/x.png";
    //# sourceMappingURL=https://maps.secret-ops.example/app.js.map
  `;
  assert.deepEqual(extractBundleGhostConstants(js, "brand-a.example"), [
    "api_host:staging-api.secret-ops.example",
    "s3_bucket:acme-private-assets",
    "sourcemap_host:maps.secret-ops.example",
  ]);
});

test("silent signal parsers handle favicon hash, security.txt, and TLS SAN", () => {
  const h1 = hashFaviconBytes("ICON_BYTES");
  const h2 = hashFaviconBytes("ICON_BYTES");
  assert.equal(h1, h2);
  assert.ok(h1.startsWith("fav:sha256:"));

  const sec = parseSecurityTxt(
    "# comment\nContact: mailto:sec@corp.example\nEncryption: https://corp.example/pgp.txt"
  );
  assert.deepEqual(sec, [
    "sectxt:contact:mailto:sec@corp.example",
    "sectxt:encryption:https://corp.example/pgp.txt",
  ]);

  const san = parseTlsSan(
    "DNS:brand-a.example, DNS:*.vercel.app, DNS:shared-gw.corp.example",
    "brand-a.example"
  );
  assert.deepEqual(san, ["tls_san:shared-gw.corp.example"]);
});

test("extractDeletedHistoricalTraces finds removed telemetry and ignores active ones", () => {
  const historic = '<script>const a="GTM-OLD1111"; const b="GTM-ACTIVE22";</script>';
  const deleted = extractDeletedHistoricalTraces(
    historic,
    ["gtm:GTM-ACTIVE22"],
    [],
    "brand-a.example"
  );
  assert.deepEqual(deleted, ["wayback:gtm:GTM-OLD1111"]);
});

test("parseDomainListText ignores comments, whitespace, and duplicates", () => {
  const domains = parseDomainListText(
    "# header\nhttps://www.SiteA.example/path\n\nsiteb.example # inline\nsitea.example"
  );
  assert.deepEqual(domains, ["sitea.example", "siteb.example"]);
});

test("offline 4-domain scenario clusters the 3 linked domains and isolates control domain", async () => {
  const fixturePath = resolve(
    process.cwd(),
    "fixtures/scenario-shell-network.json"
  );
  const scenario = JSON.parse(
    await readFile(fixturePath, "utf8")
  ) as OfflineScenarioFixture;

  const profiles = scenario.domains.map(analyzeOfflineFixture);
  const reports = compareCorpus(profiles, { useIdf: false });
  const clustering = buildClusters(profiles, reports, 30);

  assert.equal(clustering.clusters.length, 1);
  assert.deepEqual(clustering.clusters[0].domains, [
    "eskicuzdan-tr.example",
    "hizlicuzdan.example",
    "novapay-tr.example",
  ]);
  assert.deepEqual(clustering.isolatedDomains, ["bagimsiz-magaza.example"]);

  const html = generateHtmlReport(profiles, reports, clustering);
  assert.ok(html.includes("<!doctype html>"));
  assert.ok(html.includes("novapay-tr.example"));
  assert.ok(html.includes("eskicuzdan-tr.example"));
  assert.ok(!html.includes("https://cdn."), "HTML report must be 100% offline");
});

test("IDF mode dampens signals shared across every domain in a 3+ corpus", () => {
  const sharedCsp = "connect-src 'self' https://shared-agency-api.example";
  const profiles = [
    analyzeOfflineFixture({
      domain: "site-a.example",
      headers: { "content-security-policy": sharedCsp },
    }),
    analyzeOfflineFixture({
      domain: "site-b.example",
      headers: { "content-security-policy": sharedCsp },
    }),
    analyzeOfflineFixture({
      domain: "site-c.example",
      headers: { "content-security-policy": sharedCsp },
    }),
  ];

  const baseReports = compareCorpus(profiles, { useIdf: false });
  const idfReports = compareCorpus(profiles, { useIdf: true });
  assert.ok(idfReports[0].score < baseReports[0].score);
});

test("MCP JSON-RPC handler responds to initialize and tools/list", async () => {
  const initRes = await handleMcpRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
  });
  assert.ok(initRes && initRes.result);
  assert.equal(
    (initRes.result as { serverInfo: { name: string } }).serverInfo.name,
    "veiltrace"
  );

  const listRes = await handleMcpRequest({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
  });
  assert.ok(listRes && listRes.result);
  const tools = (listRes.result as { tools: Array<{ name: string }> }).tools;
  assert.deepEqual(
    tools.map((t) => t.name),
    ["veiltrace_compare_domains", "veiltrace_analyze_domain"]
  );
});
