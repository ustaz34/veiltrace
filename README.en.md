<p align="center"><img src="docs/logo.svg" width="420" alt="VeilTrace"></p>

<p align="center">Finds the public traces that tie seemingly separate websites to one operator.</p>

<p align="center"><a href="README.md">Türkçe</a></p>

CDNs and redacted WHOIS records hide who runs a site. But someone who builds several sites often reuses the same analytics account, DMARC mailbox, certificate or storage bucket. VeilTrace collects those shared traces, scores them and groups the sites.

- No runtime dependencies, API keys or database. Needs Node.js 20 or later.
- Every score shows the traces behind it.
- A page that could not be read is reported as "insufficient data", never as "no link".
- Also runs as an MCP server for AI tools.

The command output and the HTML report are in Turkish for now. JSON output uses English keys.

![VeilTrace report: domains in columns, shared traces in rows](docs/report-light.png)

## Install

```bash
git clone https://github.com/ustaz34/veiltrace.git
cd veiltrace
npm install
npm run build
npm link        # installs the veiltrace command
```

To try it without network access, run `npm run demo:html` and open `veiltrace-report.html`.

## Use

```bash
veiltrace site1.com site2.com site3.com
veiltrace --file list.txt --html report.html
veiltrace site1.com site2.com --history          # also look for deleted traces in the Wayback Machine
veiltrace site1.com site2.com --json > result.json
```

Run `veiltrace --help` for all options.

## Scoring

**Ownership traces** point to one account or operator: verification tokens, analytics and SaaS IDs, DMARC mailboxes, reporting endpoints, storage buckets, staging hosts, `security.txt` entries, certificates. **Supporting traces** can be identical on unrelated sites: favicons, headers, SPF includes, CSP hosts, ordinary API hosts. Supporting traces alone are capped at 29 points and never form a cluster.

70 and above is a strong link (`YUKSEK_ESLESME`), 30-69 a possible one (`ORTA_SUPHE`), below that no link (`DUSUK_BAGIMSIZ`), or insufficient data (`YETERSIZ_VERI`) when a page could not be read. The full weight table is in the [Turkish README](README.md#puanlama).

## Accuracy

On 29 December 2026, 82 sites with publicly known owners were scanned. A link means 30 points or more.

| Set | Pairs | Right | Wrong | Missed | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tuning (47 sites, rules were adjusted after seeing these) | 1081 | 45 | 2 | 5 | 0.96 | 0.90 |
| Holdout (35 sites, not scanned before the rules were set) | 595 | 17 | 0 | 7 | 1.00 | 0.71 |
| Between the two sets | 1645 | 0 | 0 | 0 | | |

Both wrong links come from an old DMARC mailbox left on sites that were sold to different companies that year. These sites belong to large, known organisations; results for small sites, or for operators who hide their traces on purpose, may differ. Repeat it with `npm run benchmark`.

## Limits

- **A score is not a probability.** The weights were set by hand; the measurement above only tests the 30-point threshold.
- **A trace can point to a former owner.** Records often stay behind after a site is sold.
- **A shared trace does not always mean a shared owner.** Clients of one agency, or users of one site builder, can carry the same IDs.
- **Scans are visible.** VeilTrace sends ordinary HTTP, DNS and TLS requests, so your IP address and the `VeilTrace` user agent appear in the target's logs.
- It does not bypass bot protection and does not execute JavaScript.

Built for brand protection, fraud research and security work. Do not use it to track private individuals, or to accuse anyone without confirming the result elsewhere.

## MCP

```json
{
  "mcpServers": {
    "veiltrace": {
      "command": "node",
      "args": ["/full/path/veiltrace/dist/cli.js", "--mcp"]
    }
  }
}
```

MIT licensed.
