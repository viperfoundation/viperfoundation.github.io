// Phone check for the hero product cards (js/ecosystem3d.js, js/eco.js): no card opens on its own, a tapped card
// never covers the headline, and the ×, a tap outside and Escape close it. WebKit, iPhone size, touch.
// Run with any Playwright that has WebKit installed (no package.json here, nothing to install):
//   python3 -m http.server 8000 &   PLAYWRIGHT=/path/to/node_modules/playwright node tests/eco-cards.js http://127.0.0.1:8000/
// Covers the live 3D scene and the reduced-motion Lottie, EN and RU, 390x844 and 430x932.
const { webkit } = require(process.env.PLAYWRIGHT || "playwright");
const assert = require("assert");
const base = process.argv[2] || "http://127.0.0.1:8000/";

const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const tipRect = (p) => p.evaluate(() => {
  const t = [...document.querySelectorAll(".eco-tip")].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
  return t ? t.getBoundingClientRect().toJSON() : null;
});
const h1Rect = (p) => p.evaluate(() => document.getElementById("hero-h").getBoundingClientRect().toJSON());

// Tap across the stage until a product answers (the ring turns, so its spot is not fixed).
async function tapProduct(p) {
  const s = await p.evaluate(() => document.getElementById("eco").getBoundingClientRect().toJSON());
  for (let y = s.top + 0.12 * s.height; y < s.top + 0.85 * s.height; y += s.height / 12)
    for (let x = s.left + 0.1 * s.width; x < s.right - 0.05 * s.width; x += s.width / 9) {
      await p.touchscreen.tap(x, y); await p.waitForTimeout(150);
      if (await tipRect(p)) return [x, y];
    }
  return null;
}

(async () => {
  const b = await webkit.launch();
  let n = 0;
  try {
    for (const motion of ["no-preference", "reduce"]) for (const lang of ["", "ru/"]) for (const [width, height] of [[390, 844], [430, 932]]) {
      const name = `${motion} ${lang || "en/"} ${width}x${height}`;
      const ctx = await b.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, reducedMotion: motion });
      const p = await ctx.newPage();
      await p.goto(base + lang);
      await p.waitForTimeout(6000);
      if (motion === "no-preference") assert(await p.evaluate(() => document.getElementById("eco").classList.contains("live")), name + ": the 3D scene went live");
      assert.equal(await tipRect(p), null, name + ": a card is open 6 s after load with no tap");

      assert(await tapProduct(p), name + ": no product answered a tap");
      const t = await tipRect(p), h = await h1Rect(p);
      assert(!overlap(t, h), `${name}: the card ${JSON.stringify(t)} covers the headline ${JSON.stringify(h)}`);
      assert(t.top >= (await p.evaluate(() => document.querySelector("header").getBoundingClientRect().bottom)), name + ": the card is under the header");

      await p.locator(".eco-x").tap(); await p.waitForTimeout(150);
      assert.equal(await tipRect(p), null, name + ": × did not close the card");
      await tapProduct(p);
      await p.touchscreen.tap(width / 2, h.top + 20); await p.waitForTimeout(150); // on the headline
      assert.equal(await tipRect(p), null, name + ": a tap outside did not close the card");
      await tapProduct(p);
      await p.keyboard.press("Escape"); await p.waitForTimeout(150);
      assert.equal(await tipRect(p), null, name + ": Escape did not close the card");
      await ctx.close();
      console.log("ok", name); n++;
    }
  } finally { await b.close(); }
  console.log(`${n}/8 passed`);
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
