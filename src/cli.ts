#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { analyzeDomains, analyzeOfflineFixture } from "./analyzer.js";
import { buildClusters } from "./clustering.js";
import {
  DEFAULT_CLUSTER_THRESHOLD,
  DEFAULT_CONCURRENCY,
  DEFAULT_MAX_BUNDLES,
  VERSION,
} from "./constants.js";
import { formatTextReport } from "./formatter.js";
import { runApp } from "./app/run.js";
import { startMcpStdioServer } from "./mcp/server.js";
import { generateHtmlReport } from "./reporters/htmlReport.js";
import { compareCorpus } from "./scoring.js";
import type { DomainDna, OfflineScenarioFixture } from "./types.js";
import { normalizeDomain, parseDomainListText } from "./utils.js";

const HELP_TEXT = `
VeilTrace v${VERSION}: alan adları arasındaki ortak izleri bulur.

Kullanım:
  veiltrace <domain1> <domain2> [...] [seçenekler]
  veiltrace --file <liste.txt> [seçenekler]
  veiltrace --fixture <dosya.json> [seçenekler]
  veiltrace --app
  veiltrace --mcp

Seçenekler:
  --app                 Küçük pencereyi açar
  --file <yol>          Alan adlarını dosyadan okur (satır başına bir tane)
  --html <yol>          Tek dosyalık, çevrimdışı HTML raporu yazar
  --json                Sonucu JSON olarak yazdırır
  --history             Wayback Machine'de silinmiş izleri de arar
  --idf                 Listede yaygın olan destekleyici izlerin puanını düşürür
  --threshold <0-100>   Kümeleme eşiği (varsayılan: ${DEFAULT_CLUSTER_THRESHOLD})
  --concurrency <N>     Aynı anda taranan alan adı (varsayılan: ${DEFAULT_CONCURRENCY})
  --max-bundles <N>     Alan adı başına okunan JS paketi (varsayılan: ${DEFAULT_MAX_BUNDLES})
  --no-bundles          JS paketlerini okumaz
  --no-silent           Favicon, security.txt ve TLS sertifikasını okumaz
  --fixture <yol>       Ağa çıkmadan örnek senaryo çalıştırır
  --mcp                 stdio üzerinden MCP sunucusu başlatır
  -v, --version         Sürümü yazdırır
  -h, --help            Bu metni gösterir
`.trim();

function integer(
  name: string,
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`--${name} ${min} ile ${max} arasında bir tam sayı olmalı.`);
  }
  return value;
}

export async function runCli(argv: string[]): Promise<number> {
  const { values: flags, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      file: { type: "string" },
      html: { type: "string" },
      fixture: { type: "string" },
      threshold: { type: "string" },
      concurrency: { type: "string" },
      "max-bundles": { type: "string" },
      json: { type: "boolean" },
      history: { type: "boolean" },
      idf: { type: "boolean" },
      "no-bundles": { type: "boolean" },
      "no-silent": { type: "boolean" },
      app: { type: "boolean" },
      mcp: { type: "boolean" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });

  if (flags.help) {
    console.log(HELP_TEXT);
    return 0;
  }
  if (flags.version) {
    console.log(VERSION);
    return 0;
  }
  if (flags.app) {
    await runApp((url) => console.error(`Pencere açılmazsa: ${url}`));
    return 0;
  }
  if (flags.mcp) {
    startMcpStdioServer();
    return 0;
  }

  const threshold = integer("threshold", flags.threshold, DEFAULT_CLUSTER_THRESHOLD, 0, 100);
  const concurrency = integer("concurrency", flags.concurrency, DEFAULT_CONCURRENCY, 1, 50);
  const maxBundles = integer("max-bundles", flags["max-bundles"], DEFAULT_MAX_BUNDLES, 0, 50);

  let profiles: DomainDna[];
  if (flags.fixture) {
    const scenario = JSON.parse(
      await readFile(flags.fixture, "utf8")
    ) as OfflineScenarioFixture;
    profiles = scenario.domains.map(analyzeOfflineFixture);
  } else {
    const listed = flags.file
      ? parseDomainListText(await readFile(flags.file, "utf8"))
      : [];
    const domains = [...new Set([...positionals.map(normalizeDomain), ...listed])];
    if (domains.length < 2) {
      throw new Error("En az iki farklı alan adı gerekli. Yardım: veiltrace --help");
    }
    profiles = await analyzeDomains(domains, {
      scanBundles: !flags["no-bundles"],
      scanSilentSignals: !flags["no-silent"],
      includeHistory: flags.history,
      maxBundles,
      concurrency,
      onProgress: (done, total, p) =>
        console.error(`[${done}/${total}] ${p.domain}`),
    });
  }

  const reports = compareCorpus(profiles, { useIdf: flags.idf });
  const clustering = buildClusters(profiles, reports, threshold);

  if (flags.html) {
    await writeFile(
      flags.html,
      generateHtmlReport(profiles, reports, clustering),
      "utf8"
    );
    console.error(`HTML raporu yazıldı: ${flags.html}`);
  }

  console.log(
    flags.json
      ? JSON.stringify({ version: VERSION, clustering, profiles, reports }, null, 2)
      : formatTextReport(profiles, reports, clustering)
  );
  return 0;
}

// npm installs the command as a symlink, so compare real paths, not names.
const isDirectExecution =
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  runCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      console.error(`Hata: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    }
  );
}
