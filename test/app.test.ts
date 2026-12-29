import assert from "node:assert/strict";
import { request } from "node:http";
import test from "node:test";
import { startAppServer } from "../src/app/server.js";
import { analyzeOfflineFixture, type analyzeDomains } from "../src/index.js";

const fakeAnalyze = (async (domains, options) =>
  domains.map((domain, i) => {
    const profile = analyzeOfflineFixture({ domain, html: "GTM-ABC1234" });
    options?.onProgress?.(i + 1, domains.length, profile);
    return profile;
  })) as typeof analyzeDomains;

type Event = { type: string; message?: string; pairs?: Array<{ score: number }> };

async function scan(url: string, sites: string): Promise<Event[]> {
  const res = await fetch(`${url}scan`, { method: "POST", body: JSON.stringify({ sites }) });
  return (await res.text()).trim().split("\n").map((line) => JSON.parse(line) as Event);
}

test("the window scans a list and serves the full report", async () => {
  const app = await startAppServer({ analyze: fakeAnalyze });
  try {
    assert.match(await (await fetch(app.url)).text(), /Karşılaştır/);
    assert.equal((await fetch(`${app.url}report`)).status, 404);
    const events = await scan(app.url, "https://www.a.example/x\nb.example");
    assert.deepEqual(events.map((e) => e.type), ["start", "progress", "progress", "result"]);
    assert.equal(events[3].pairs?.[0].score, 45);
    assert.match(await (await fetch(`${app.url}report`)).text(), /İz çizelgesi/);
  } finally {
    app.close();
  }
});

test("bad lists are explained instead of scanned", async () => {
  const app = await startAppServer({ analyze: fakeAnalyze });
  try {
    assert.match((await scan(app.url, "a.example\nwww.a.example"))[0].message ?? "", /en az iki/);
    assert.match((await scan(app.url, "a.example\n192.168.1.1"))[0].message ?? "", /192\.168\.1\.1/);
  } finally {
    app.close();
  }
});

test("other web pages cannot reach the window", async () => {
  const app = await startAppServer({ analyze: fakeAnalyze });
  try {
    const { origin, port, pathname } = new URL(app.url);
    assert.equal((await fetch(`${origin}/`)).status, 403);
    assert.equal((await fetch(`${origin}/${"0".repeat(48)}/scan`, { method: "POST" })).status, 403);
    const rebound = await new Promise<number | undefined>((done) =>
      request({ host: "127.0.0.1", port, path: pathname, headers: { host: `evil.example:${port}` } }, (res) => {
        res.resume();
        done(res.statusCode);
      }).end()
    );
    assert.equal(rebound, 403);
  } finally {
    app.close();
  }
});

test("the program ends after its window is closed", async () => {
  let idle = 0;
  const app = await startAppServer({ analyze: fakeAnalyze, graceMs: 30, onIdle: () => idle++ });
  try {
    const window = new AbortController();
    // Reading keeps the connection from being garbage-collected.
    const res = await fetch(`${app.url}alive`, { signal: window.signal });
    const reading = res.text().catch(() => "");
    await new Promise((done) => setTimeout(done, 80));
    assert.equal(idle, 0);
    window.abort();
    await reading;
    await new Promise((done) => setTimeout(done, 150));
    assert.equal(idle, 1);
  } finally {
    app.close();
  }
});
