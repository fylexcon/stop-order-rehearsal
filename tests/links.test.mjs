// Crawls every internal link starting from / and /app on a production build.
// Run after `npm run build`: `npm run test:links`. Uses the demo, so no API key is needed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { runQuery } from "../lib/api-replay.mjs";

const PORT = 3200 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    stdio: "ignore",
    env: { ...process.env, COINGECKO_API_KEY: "", RESEND_API_KEY: "" },
  });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + "/");
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
});

after(() => server?.kill());

const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

test("every internal link returns 200", async () => {
  const seen = new Set();
  const queue = ["/", "/app", "/r?demo=fartcoin-2026-11-20&stopPct=10"];
  const bad = [];
  while (queue.length) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const res = await fetch(BASE + path, { redirect: "manual" });
    if (res.status !== 200) bad.push(`${path} -> ${res.status}`);
    if (!(res.headers.get("content-type") ?? "").includes("text/html")) continue;
    for (const h of hrefs(await res.text())) {
      if (!h.startsWith("/") || h.startsWith("//") || h.startsWith("/_next/")) continue;
      const clean = h.split("#")[0] || "/";
      if (!seen.has(clean)) queue.push(clean);
    }
  }
  assert.ok(seen.size >= 3, `crawled ${seen.size} pages`);
  assert.deepEqual(bad, []);
});

test("workspace study links to the 18-pool CSV attachment", async () => {
  const html = await (await fetch(BASE + "/app")).text();
  assert.match(html, /14\.77%/);
  assert.match(html, /42\.55%/);
  assert.ok(hrefs(html).includes("/study.csv"));
  const response = await fetch(BASE + "/study.csv");
  assert.match(response.headers.get("content-type"), /text\/csv/);
  assert.match(response.headers.get("content-disposition"), /attachment/);
  assert.equal((await response.text()).trim().split("\n").length, 19);
});

test("API routes answer without a key: demo works, live degrades politely", async () => {
  const demo = await fetch(`${BASE}/api/replay?demo=fartcoin-2026-11-20&stopPct=10`);
  assert.equal(demo.status, 200);
  assert.equal((await demo.json()).result.verdict, "wick_only");
  const og = await fetch(`${BASE}/api/og?demo=fartcoin-2026-11-20&stopPct=10`);
  assert.equal(og.headers.get("content-type"), "image/png");
  const fb = await fetch(`${BASE}/api/feedback`, { headers: { referer: `${BASE}/app` } });
  assert.equal(fb.status, 200);
});

test("hostile or malformed queries never 500", async () => {
  const paths = [
    "/app?mint=9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump&stop=0.07&start=abc",
    "/app?demo=constructor&stop=1",
    "/r?demo=constructor&stop=1",
    "/r?demo=__proto__&stop=1",
    "/api/og?demo=constructor&stop=1",
    "/api/replay?demo=constructor&stop=1",
    "/api/replay?mint=9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump&stop=0.07&start=abc",
  ];
  const bad = [];
  for (const p of paths) {
    const res = await fetch(BASE + p);
    if (res.status >= 500) bad.push(`${p} -> ${res.status}`);
  }
  assert.deepEqual(bad, []);
});

test("the custom workspace renders instructions, settings and recorded results without JavaScript", async () => {
  const html = (await (await fetch(BASE + "/app")).text()).split("<script>self.__next_f")[0];
  assert.match(html, /Enter a mint or pool to find the first sell/);
  const glossary = html.match(/<details class="workspace-glossary">([\s\S]*?)<\/details>/)?.[1];
  assert.ok(glossary && html.indexOf(glossary) < html.indexOf("Replay mode"));
  for (const term of ["bps", "Wick", "Gap", "Slippage"]) assert.ok(glossary.includes(`<dt>${term}</dt>`));
  assert.match(glossary, /100 bps equals 1%/);
  assert.match(html, /href="#settings">Edit settings/);
  assert.match(html, /aria-label="Stop percent below entry"[^>]*value="10"/);
  assert.ok(hrefs(html).some(h => h.startsWith("/r?demo=fartcoin-")));
  assert.ok(hrefs(html).some(h => h.startsWith("/r?demo=chadmas-")));
  const qs = "demo=fartcoin-2026-11-20&stop=0.0735&entry=0.0809333";
  const demo = (await (await fetch(`${BASE}/app?${qs}`)).text()).split("<script>self.__next_f")[0];
  const replay = hrefs(demo).find(h => h.startsWith("/r?"));
  assert.ok(replay, "without JavaScript, a replay URL links to its server-rendered result");
  assert.deepEqual(Object.fromEntries(new URL(replay, BASE).searchParams), Object.fromEntries(new URLSearchParams(qs)));
});

test("the recorded share pages identify their verdict and link all three Solscan records", async () => {
  for (const [qs, title] of [
    ["demo=fartcoin-2026-11-20&stop=0.07284", "FARTCOIN · Wick only · first sell 39.4 bps below stop"],
    ["demo=chadmas-gap-2026-12-08&stop=0.000264058", "CHADMAS · Gap through · first sell 415.8 bps below stop"],
    ["demo=fartcoin-2026-11-20&stop=0.0735&entry=0.0809333", "FARTCOIN · Clean stop out · first sell 14.8 bps below stop"],
  ]) {
    const html = await (await fetch(BASE + "/r?" + qs)).text();
    assert.ok(html.includes(`<title>${title} | Stop Rehearsal</title>`));
    assert.ok(html.includes(`name="description" content="${title.split(" · first")[0]}`));
    if (qs.includes("0.0735")) assert.match(html, /9 candles closed at or below the stop, more than the 2 allowed for a wick\. The window ended above it\.<\/h1>/);
    const { body } = await runQuery(Object.fromEntries(new URLSearchParams(qs)), { verify: async () => null });
    const links = hrefs(html);
    assert.ok(links.includes(`https://solscan.io/tx/${body.result.print.tx}`));
    assert.ok(links.includes(`https://solscan.io/token/${body.mint}`));
    assert.ok(links.includes(`https://solscan.io/account/${body.pool.address}`));
  }
});

test("the share page shows a price and return range for recorded tied sells", async () => {
  const res = await fetch(`${BASE}/r?demo=fartcoin-2026-11-20&stop=0.07648538356082782`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /\$0\.076450–\$0\.076485/);
  assert.match(html, /-5\.54% to -5\.50%/);
  assert.match(html, /2(?:<!-- -->)? sells could have come first/);
  assert.doesNotMatch(html, /https:\/\/solscan\.io\/tx\/|Transaction and pool checked on Solana/);
});

test("share pages include dollar shortfall alongside basis points when size is given", async () => {
  const wick = await (await fetch(`${BASE}/r?demo=fartcoin-2026-11-20&stop=0.07284&size=1000`)).text();
  assert.match(wick, /39\.4 bps/);
  assert.match(wick, /\$3\.94 on \$1,000/);
  const gap = await (await fetch(`${BASE}/r?demo=chadmas-gap-2026-12-08&stop=0.000264058&size=1000`)).text();
  assert.match(gap, /415\.8 bps/);
  assert.match(gap, /\$41\.58 on \$1,000/);
});

test("a rate-limited live OG request serves an uncached fallback image", async () => {
  const q = "mint=9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump&stop=0.07&start=1795176000";
  let res;
  for (let i = 0; i <= 20; i++) res = await fetch(`${BASE}/api/replay?${q}`);
  assert.equal(res.status, 429);
  const og = await fetch(`${BASE}/api/og?${q}`);
  assert.equal(og.headers.get("content-type"), "image/png");
  assert.match(og.headers.get("cache-control") ?? "", /no-store/);
});

test("landing describes the RPC check without promising success and shows the updated demo", async () => {
  const html = await (await fetch(BASE + "/")).text();
  assert.match(html, /show the Solana RPC result/);
  assert.doesNotMatch(html, /trade verified on Solana/i);
  assert.match(html, /39\.4 bps/);
  assert.match(html, /-10\.35%/);
  assert.match(html, /14\.77%/);
  assert.match(html, /42\.55%/);
  assert.ok(hrefs(html).includes("/study"));
  assert.ok(hrefs(html).includes("/study.csv"));
});

test("full study page renders all 18 pools and links the CSV", async () => {
  const html = await (await fetch(BASE + "/study")).text();
  assert.match(html, /14\.77%/);
  assert.match(html, /42\.55%/);
  assert.match(html, /JUP \/ SOL/);
  assert.match(html, /ANT \/ USDC/);
  assert.match(html, /\$WIF \/ SOL/);
  assert.ok(hrefs(html).includes("/study.csv"));
});

test("production form routes reject untrusted POSTs and report disabled for same-origin JSON", async () => {
  for (const path of ["/api/feedback", "/api/subscribe"]) {
    const submit = (headers, body = "{}") => fetch(BASE + path, { method: "POST", headers, body });
    assert.equal((await submit({ "content-type": "application/json" })).status, 403);
    assert.equal((await submit({ origin: "https://other.example", "content-type": "application/json" })).status, 403);
    assert.equal((await submit({ origin: BASE, "content-type": "text/plain" })).status, 415);
    assert.equal((await submit({ origin: BASE, "content-type": "application/json" }, "x".repeat(8193))).status, 413);
    const closed = await submit({ origin: BASE, referer: BASE + "/app", "content-type": "application/json" });
    assert.equal(closed.status, 503);
    assert.equal((await closed.json()).disabled, true);
    const status = await fetch(BASE + path, { headers: { referer: BASE + "/app" } });
    assert.deepEqual(await status.json(), { enabled: false });
    assert.equal((await fetch(BASE + path, { headers: { referer: "https://other.example/" } })).status, 403);
  }
});
