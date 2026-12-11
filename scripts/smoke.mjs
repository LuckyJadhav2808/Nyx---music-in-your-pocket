// Smoke test: node scripts/smoke.mjs [baseUrl]   (needs playwright, e.g. installed in /tmp/pw)
import { createRequire } from "node:module";
const require = createRequire("/tmp/pw/");
const { chromium } = require("playwright");

const BASE = process.argv[2] || "http://localhost:3111";
const U = (p) => `${BASE}${p}${p.includes("?") ? "&" : "?"}nosw=1`;
const results = [];
const t = async (name, fn) => {
  try {
    await fn();
    results.push(["PASS", name]);
  } catch (e) {
    results.push(["FAIL", `${name} — ${String(e.message).split("\n")[0].slice(0, 120)}`]);
  }
};
const ok = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && !/net::|Failed to load resource|ytimg|youtube|googlevideo|lrclib|favicon|403|404|CORS/i.test(m.text()) && errors.push(m.text()));

await t("loads without console errors", async () => {
  await page.goto(U("/"), { waitUntil: "domcontentloaded" });
  await page.getByText("Skip", { exact: true }).click({ timeout: 8000 }).catch(() => {});
  await page.waitForSelector("h1");
  await page.waitForTimeout(1500);
  ok(errors.length === 0, errors.slice(0, 2).join(" | "));
});

await t("page navigation", async () => {
  for (const [href, text] of [["/library", "Liked songs"], ["/search", "Search"], ["/settings", "Settings"], ["/import", "Import a playlist"], ["/about", "How Nyx works"]]) {
    await page.goto(U(href), { waitUntil: "domcontentloaded" });
    await page.getByText(text).first().waitFor({ timeout: 8000 });
  }
  await page.goto(U("/nope"));
  await page.getByText("skipped ahead").waitFor({ timeout: 8000 });
});

let firstTrack = null;
await t("search shows results", async () => {
  await page.goto(U("/search"), { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  await page.click("#search-input");
  await page.keyboard.type("daft punk get lucky", { delay: 15 });
  await page.waitForSelector('[role="button"][aria-label*=" by "]', { timeout: 30000 });
  ok((await page.locator('[role="button"][aria-label*=" by "]').count()) > 3, "too few rows");
  firstTrack = await page.evaluate(async () => (await (await fetch("/api/search?q=daft+punk+get+lucky")).json()).songs.slice(0, 4));
  ok(firstTrack.length >= 3, "api songs");
});

await t("create / rename / delete playlist", async () => {
  await page.goto(U("/library"), { waitUntil: "domcontentloaded" });
  await page.getByLabel("New playlist").first().click();
  await page.getByLabel("New playlist", { exact: true }).last().fill("Test mix");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Test mix" }).waitFor({ timeout: 8000 });
  await page.getByLabel("More options").click();
  await page.getByText("Rename", { exact: true }).click();
  const input = page.getByLabel("Rename playlist");
  await input.fill("Renamed mix");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Renamed mix" }).waitFor({ timeout: 8000 });
  await page.getByLabel("More options").click();
  await page.getByText("Delete", { exact: true }).click();
  await page.waitForURL(/library/, { timeout: 8000 });
  await page.waitForTimeout(1200);
  const left = await page.locator("button[aria-label^='Renamed mix']").count();
  ok(left === 0, `still listed (${left})`);
});

await t("like / unlike + persistence after reload", async () => {
  await page.goto(U("/search?q=daft+punk+get+lucky"), { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[role="button"][aria-label*=" by "]', { timeout: 30000 });
  const like = page.getByLabel("Like", { exact: true }).first();
  await like.click();
  await page.getByLabel("Unlike", { exact: true }).first().waitFor();
  await page.waitForTimeout(600);
  await page.goto(U("/playlist/liked"), { waitUntil: "domcontentloaded" });
  await page.waitForSelector('button[aria-label*=" by "]', { timeout: 10000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('button[aria-label*=" by "]', { timeout: 10000 });
  await page.getByLabel("List view").click();
  await page.getByLabel("Unlike", { exact: true }).first().click();
  await page.getByText("No liked songs yet").waitFor({ timeout: 8000 });
});

await t("playlist persists after reload", async () => {
  await page.goto(U("/library"), { waitUntil: "domcontentloaded" });
  await page.getByLabel("New playlist").first().click();
  await page.getByLabel("New playlist", { exact: true }).last().fill("Persist me");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Persist me" }).waitFor();
  await page.waitForTimeout(500);
  await page.goto(U("/library"), { waitUntil: "domcontentloaded" });
  await page.getByLabel(/^Persist me/).waitFor({ timeout: 8000 });
});

await t("theme toggle both ways", async () => {
  await page.goto(U("/settings"), { waitUntil: "domcontentloaded" });
  await page.getByRole("radio", { name: "dark" }).click();
  await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
  await page.getByRole("radio", { name: "light" }).click();
  await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
});

await t("settings persist (crossfade)", async () => {
  await page.goto(U("/settings"), { waitUntil: "domcontentloaded" });
  await page.getByRole("switch", { name: "Crossfade" }).click();
  await page.getByLabel("Crossfade seconds").evaluate((el) => { el.disabled = false; });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("switch", { name: "Crossfade" }).waitFor();
  ok((await page.getByRole("switch", { name: "Crossfade" }).getAttribute("aria-checked")) === "false", "toggle not persisted");
});

await t("queue add / remove / reorder", async () => {
  await page.goto(U("/"), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__aura?.engine, null, { timeout: 10000 });
  const r = await page.evaluate(async (tracks) => {
    const a = window.__aura;
    a.engine.playQueue([tracks[0]], 0);
    a.engine.addToEnd(tracks[1]);
    a.engine.addToEnd(tracks[2]);
    a.engine.addNext(tracks[3]);
    const q1 = a.usePlayer.getState().queue.map((x) => x.id);
    const up = a.usePlayer.getState().queue.slice(1).reverse();
    a.engine.setUpcoming(up);
    const q2 = a.usePlayer.getState().queue.map((x) => x.id);
    a.engine.removeFromQueue(a.usePlayer.getState().queue[2].qid);
    const q3 = a.usePlayer.getState().queue.map((x) => x.id);
    return { q1, q2, q3 };
  }, firstTrack);
  ok(r.q1.length === 4 && r.q1[1] === firstTrack[3].id, "add/next");
  ok(r.q2[1] === r.q1[3], "reorder");
  ok(r.q3.length === 3, "remove");
  await page.getByText("Next up").first().waitFor({ timeout: 5000 });
});

let playback = "not run";
await t("playback soft check", async () => {
  const res = await page.evaluate(async (tr) => {
    const a = window.__aura;
    a.playTrack(tr[0], tr);
    const t0 = Date.now();
    let first = null;
    while (Date.now() - t0 < 26000) {
      await new Promise((r) => setTimeout(r, 500));
      const s = a.usePlayer.getState().status;
      const p = a.useProgress.getState().position;
      if (s === "playing" && first === null) first = p;
      if (s === "playing" && first !== null && p > first + 1.5) return { state: "playing", p };
      if (s === "error") return { state: "terminal-error" };
    }
    const s = a.usePlayer.getState();
    return { state: s.status, idx: s.index, unavailable: Object.keys(s.unavailable).length };
  }, firstTrack);
  playback = JSON.stringify(res);
  ok(res.state !== "loading", "stuck loading beyond 20s");
});

await browser.close();
for (const [s, n] of results) console.log(`${s}: ${n}`);
console.log(`INFO playback: ${playback}`);
process.exit(results.some((r) => r[0] === "FAIL") ? 1 : 0);
