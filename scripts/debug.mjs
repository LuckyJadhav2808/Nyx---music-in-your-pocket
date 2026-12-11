// node scripts/debug.mjs /path  -> prints console + page errors + body text, saves /tmp/shot.png
import { createRequire } from "node:module";
const { chromium } = createRequire("/tmp/pw/")("playwright");
const path = process.argv[2] || "/library";
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 420, height: 880 } })).newPage();
p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log("console." + m.type(), m.text().slice(0, 300)));
p.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 400)));
await p.goto(`http://localhost:3111${path}${path.includes("?") ? "&" : "?"}nosw=1`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(6000);
console.log("ROWS:", await p.locator('[role="button"][aria-label*=" by "]').count());
console.log("TEXT:", (await p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400));
await p.screenshot({ path: "/tmp/shot.png" });
await b.close();
