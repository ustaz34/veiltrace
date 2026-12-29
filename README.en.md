<p align="center"><img src="docs/logo.svg" width="420" alt="VeilTrace"></p>

<p align="center">Finds the public traces that tie seemingly separate websites to one operator.</p>

<p align="center"><a href="README.md">Türkçe</a></p>

<p align="center">
  <a href="https://github.com/ustaz34/veiltrace/releases/latest/download/VeilTrace.exe"><b>Download for Windows (VeilTrace.exe)</b></a>
</p>

CDNs and redacted WHOIS records hide who runs a site. But someone who builds several sites often reuses the same analytics account, DMARC mailbox, certificate or storage bucket. VeilTrace collects those shared traces, scores them and groups the sites.

- No API keys, account or database. Scans run on your own computer.
- Every score shows the traces behind it.
- A page that could not be read is reported as "insufficient data", never as "no link".
- Also runs as an MCP server for AI tools.

The command output and the HTML report are in Turkish for now. JSON output uses English keys.

![VeilTrace report: domains in columns, shared traces in rows](docs/report-light.png)

## Windows program

Download [VeilTrace.exe](https://github.com/ustaz34/veiltrace/releases/latest/download/VeilTrace.exe), double-click it, enter one site per line and press **Karşılaştır** (Compare). There is nothing to install. The program is not code-signed, so Windows may warn you: check that you downloaded it from this repository, then choose **More info** and **Run anyway**. It is built from this code by [GitHub Actions](.github/workflows/app.yml), and its SHA-256 is on the release page.

On macOS and Linux, `veiltrace --app` opens the same window after the installation below.

## Command line installation

Needs Node.js 20 or later.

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

**Ownership traces** point to one account or operator: verification tokens, analytics and SaaS IDs, DMARC mailboxes, reporting endpoints, storage buckets, staging hosts, contact mailboxes, shared policies, social accounts, copyright holders, "Made by" credits, a shared Cloudflare name server pair, `security.txt` entries, certificates. **Supporting traces** can be identical on unrelated sites: favicons, headers, SPF includes, CSP hosts, ordinary API hosts. Supporting traces alone are capped at 29 points and never form a cluster.

70 and above is a strong link (`YUKSEK_ESLESME`), 30-69 a possible one (`ORTA_SUPHE`), below that no link (`DUSUK_BAGIMSIZ`), or insufficient data (`YETERSIZ_VERI`) when a page could not be read. The full weight table is in the [Turkish README](README.md#puanlama).

## Accuracy

On 29 December 2026, 162 sites with publicly known owners were scanned. A link means 30 points or more.

| Set | Pairs | Right | Wrong | Missed | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Large organisations (82 sites) | 3321 | 67 | 2 | 7 | 0.97 | 0.91 |
| Small companies, foundations and open-source projects (42 sites) | 861 | 30 | 0 | 2 | 1.00 | 0.94 |
| **Holdout: 38 sites not used for tuning the rules** | 703 | 16 | 0 | 6 | 1.00 | 0.73 |
| Between sets | 8156 | 0 | 0 | 0 | | |

The rules were adjusted on the first two sets, so expect the holdout row on new sites: links that are found are reliable, but a quarter or more can be missed. The holdout scored 0.68 when first scanned; the weight of the Cloudflare trace added later was chosen from counts over all sets, so this row is no longer fully blind. **No link does not mean different owners.** Both wrong links come from records left on sites that were sold to different companies that year.

**If the operator cleans up:** removing the single strongest trace type from each correct link leaves 58 of 67 links for large organisations, but only 13 of 30 for small ones and 9 of 16 in the holdout. VeilTrace will not find someone who separates accounts and pages on purpose. This is a simulation; it was not measured on operators who actually hide.

Repeat it with `npm run benchmark`.

## Limits

- **A score is not a probability.** The weights were set by hand; the measurement above only tests the 30-point threshold.
- **Page details can be faked.** A site can print someone else's copyright name or social account.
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
