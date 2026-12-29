import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { analyzeDomains } from "../analyzer.js";
import { buildClusters } from "../clustering.js";
import { STATUS_LABELS, VERDICT_LABELS } from "../labels.js";
import { cspHash, generateHtmlReport } from "../reporters/htmlReport.js";
import { compareCorpus } from "../scoring.js";
import { isValidDomain, parseDomainListText } from "../utils.js";
import { APP_CSS, APP_HTML, APP_SCRIPT } from "./page.js";

const MAX_SITES = 100;
const MAX_BODY = 100_000;

export interface AppServer {
  url: string;
  close(): void;
}

export interface AppOptions {
  /** Called once every window has been closed for `graceMs`. */
  onIdle?: () => void;
  graceMs?: number;
  /** Replaced in tests, so that they stay offline. */
  analyze?: typeof analyzeDomains;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error("Liste çok uzun.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Serves the small window on this computer only. Other web pages must not be
 * able to start scans or read results, so every request needs the secret from
 * the start address and the exact local Host header (against DNS rebinding).
 */
export async function startAppServer(options: AppOptions = {}): Promise<AppServer> {
  const analyze = options.analyze ?? analyzeDomains;
  const graceMs = options.graceMs ?? 8_000;
  const secret = randomBytes(24).toString("hex");
  let report = "";
  let windows = 0;
  let scans = 0;
  let idleTimer: NodeJS.Timeout | undefined;

  const checkIdle = () => {
    clearTimeout(idleTimer);
    if (windows > 0 || scans > 0) return;
    idleTimer = setTimeout(() => options.onIdle?.(), graceMs);
  };

  async function scan(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const send = (event: object) => res.write(`${JSON.stringify(event)}\n`);
    scans++;
    try {
      const input = JSON.parse(await readBody(req)) as {
        sites?: unknown;
        history?: unknown;
      };
      const domains = parseDomainListText(String(input.sites ?? ""));
      res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8" });

      const invalid = domains.filter((d) => !isValidDomain(d));
      if (invalid.length > 0) {
        send({ type: "error", message: `Bu adres anlaşılamadı: ${invalid.slice(0, 3).join(", ")}` });
        return;
      }
      if (domains.length < 2) {
        send({ type: "error", message: "Karşılaştırmak için en az iki farklı site yazın." });
        return;
      }
      if (domains.length > MAX_SITES) {
        send({ type: "error", message: `Tek seferde en fazla ${MAX_SITES} site karşılaştırılabilir.` });
        return;
      }

      send({ type: "start", domains });
      const profiles = await analyze(domains, {
        includeHistory: input.history === true,
        onProgress: (done, total, p) =>
          send({
            type: "progress",
            done,
            total,
            domain: p.domain,
            ok: p.status === "ok",
            label: STATUS_LABELS[p.status],
          }),
      });
      const pairs = compareCorpus(profiles, { useIdf: true });
      const clustering = buildClusters(profiles, pairs);
      report = generateHtmlReport(profiles, pairs, clustering);
      send({
        type: "result",
        clusters: clustering.clusters.map((c) => c.domains),
        unread: profiles.filter((p) => p.status !== "ok").map((p) => p.domain),
        scriptRendered: profiles.filter((p) => p.scriptRendered).map((p) => p.domain),
        history: profiles.flatMap((p) =>
          p.warnings
            .filter((w) => w.startsWith("Wayback: "))
            .map((w) => `${p.domain}: ${w.slice(9)}`)
        ),
        pairCount: pairs.length,
        sharedCount: pairs.filter((p) => p.evidence.length > 0).length,
        pairs: pairs
          .filter((p) => p.evidence.length > 0)
          .slice(0, 50)
          .map((p) => ({
            pair: p.pair,
            score: p.score,
            strong: p.verdict === "YUKSEK_ESLESME",
            linked: p.score >= clustering.threshold,
            label: VERDICT_LABELS[p.verdict],
            evidence: p.evidence.map((e) => ({
              category: e.category,
              supporting: e.strength === "supporting",
              values: e.sharedValues.slice(0, 5),
              more: Math.max(0, e.sharedValues.length - 5),
            })),
          })),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!res.headersSent) res.writeHead(400);
      send({ type: "error", message: `Tarama tamamlanamadı: ${message}` });
    } finally {
      scans--;
      res.end();
      checkIdle();
    }
  }

  const server = createServer((req, res) => {
    const { port } = server.address() as AddressInfo;
    const [, given = "", action = ""] = (req.url ?? "").split("?")[0].split("/");
    const allowed =
      req.headers.host === `127.0.0.1:${port}` &&
      given.length === secret.length &&
      timingSafeEqual(Buffer.from(given.padEnd(48).slice(0, 48)), Buffer.from(secret));
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    if (!allowed) {
      res.writeHead(403).end();
      return;
    }

    if (req.method === "GET" && action === "") {
      res.setHeader(
        "content-security-policy",
        `default-src 'none'; script-src ${cspHash(APP_SCRIPT)}; style-src ${cspHash(APP_CSS)}; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`
      );
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(APP_HTML);
    } else if (req.method === "GET" && action === "report" && report) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(report);
    } else if (req.method === "GET" && action === "alive") {
      // Held open by the page: when it drops, the window was closed.
      windows++;
      clearTimeout(idleTimer);
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write(":\n\n");
      res.on("close", () => {
        windows--;
        checkIdle();
      });
    } else if (req.method === "POST" && action === "scan") {
      void scan(req, res);
    } else {
      res.writeHead(404).end();
    }
  });

  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", done);
  });
  // If no window ever connects, do not stay behind unseen.
  idleTimer = setTimeout(() => options.onIdle?.(), 120_000);
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/${secret}/`,
    close: () => {
      clearTimeout(idleTimer);
      server.close();
      server.closeAllConnections();
    },
  };
}
