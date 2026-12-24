// Check for js/devices3d.min.js in Playwright WebKit, phone-sized with touch (no download: point PLAYWRIGHT at an
// installed playwright package whose WebKit is in the cache).
//   PLAYWRIGHT=/path/to/node_modules/playwright node i18n/check-devices3d.mjs http://127.0.0.1:8000/
// 1. Touch screens place the live pages with a 2D matrix (WebKit drew the 3D ones mirrored and skewed).
// 2. A cancelled pointer (the browser took the swipe for scrolling) ends the drag: a later move must not turn the models.
import { createRequire } from "module";
const { webkit, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const base = process.argv[2] || "http://127.0.0.1:8000/";
const b = await webkit.launch();
const p = await (await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" })).newPage();
await p.goto(base, { waitUntil: "load" });
await p.evaluate(() => document.getElementById("d3").scrollIntoView({ block: "center" }));
await p.waitForFunction(() => document.getElementById("d3").classList.contains("live"), null, { timeout: 20000 });
await p.waitForTimeout(1500);
const tf = () => p.evaluate(() => [...document.querySelectorAll(".d3-screen")].map((e) => e.style.transform));
const t0 = await tf();
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
ok(t0.length === 2 && t0.every((t) => t.startsWith("matrix(")), "touch: both pages use a 2D matrix: " + t0.map((t) => t.slice(0, 16)).join(" | "));
await p.evaluate(() => {
  const ev = (type, x) => new PointerEvent(type, { bubbles: true, pointerType: "touch", isPrimary: true, pointerId: 7, clientX: x, clientY: 400 });
  document.getElementById("d3").dispatchEvent(ev("pointerdown", 100));
  dispatchEvent(ev("pointercancel", 100));
  document.body.dispatchEvent(ev("pointermove", 300)); // the next touch, somewhere else on the page
});
await p.waitForTimeout(1500);
const t1 = await tf();
ok(JSON.stringify(t0) === JSON.stringify(t1), "pointercancel: a later move does not turn the models");
await b.close();
process.exit(bad ? 1 : 0);
