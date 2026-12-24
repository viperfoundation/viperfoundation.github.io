// Check for the hero product cards (js/ecosystem3d.js, js/eco.js), WebKit:
// - phones (390x844, 430x932, touch): no card opens on its own; a tap on each product opens its card without scrolling
//   or navigating; the card stays clear of the header and the headline, its × clear of its link; ×, a tap outside and
//   Escape close it;
// - iPad landscape (1180x820, touch): a tap on each product opens its card without scrolling or navigating;
// - desktop (1440x900, mouse): a click on each product opens its card without scrolling or navigating, below the header.
// Live 3D scene and reduced-motion Lottie. Run with any Playwright that has WebKit installed (no package.json here):
//   python3 -m http.server 8000 &   PLAYWRIGHT=/path/to/node_modules/playwright node tests/eco-cards.js http://127.0.0.1:8000/
const { webkit } = require(process.env.PLAYWRIGHT || "playwright");
const assert = require("assert");
const base = process.argv[2] || "http://127.0.0.1:8000/";
const LANGS = ["", "ru/", "uk/", "es/", "pt-br/"];

// Taps at most a finger apart: on the iPad stage (650x755) 1/11 x 1/14 of it is 59x54 px, wider than the car at the back (about 80x33).
const PITCH = 36;
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const state = (p) => p.evaluate(() => {
  const r = (e) => e && e.getBoundingClientRect().toJSON();
  const t = [...document.querySelectorAll(".eco-tip")].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
  return { tip: r(t), name: t?.querySelector("b")?.textContent, go: r(t?.querySelector(".go")), x: r(document.querySelector(".eco-x")),
    h1: r(document.getElementById("hero-h")), head: r(document.querySelector("header")), y: scrollY, url: location.href,
    on: document.querySelector(".eco-card.on b")?.textContent };
});
const stage = (p) => p.evaluate(() => document.getElementById("eco").getBoundingClientRect().toJSON());

// A product's card just opened: nothing moved, and it sits where it should.
function checkOpen(s, s0, name, phone) {
  assert.equal(s.y, s0.y, `${name} ${s.name}: the page scrolled`);
  assert.equal(s.url, s0.url, `${name} ${s.name}: the page navigated`);
  assert(s.tip.top >= s.head.bottom, `${name} ${s.name}: the card ${s.tip.top} is under the header (${s.head.bottom})`);
  if (!phone) return;
  assert(!overlap(s.tip, s.h1), `${name} ${s.name}: the card ${JSON.stringify(s.tip)} covers the headline ${JSON.stringify(s.h1)}`);
  assert(s.x && s.x.width >= 44 && s.x.height >= 44, `${name} ${s.name}: the × is smaller than 44 px`);
  assert(!overlap(s.x, s.go), `${name} ${s.name}: the × ${JSON.stringify(s.x)} touches the link ${JSON.stringify(s.go)}`);
}

// Tap across the stage; every product that answers gets checked and closed again. Returns the names seen.
async function tapAll(p, name, phone = true) {
  const s = await stage(p), s0 = await state(p), seen = new Set();
  for (let y = s.top + 0.1 * s.height; y < s.top + 0.9 * s.height; y += Math.min(s.height / 14, PITCH))
    for (let x = s.left + 0.04 * s.width; x < s.right; x += Math.min(s.width / 11, PITCH)) {
      await p.touchscreen.tap(x, y); await p.waitForTimeout(120);
      const st = await state(p);
      if (!st.tip) continue;
      checkOpen(st, s0, name, phone); seen.add(st.name);
      await p.keyboard.press("Escape"); await p.waitForTimeout(60);
    }
  return seen;
}

async function openOne(p) { // a tap that opens some card
  const s = await stage(p);
  for (let y = s.top + 0.1 * s.height; y < s.top + 0.9 * s.height; y += Math.min(s.height / 14, PITCH))
    for (let x = s.left + 0.04 * s.width; x < s.right; x += Math.min(s.width / 11, PITCH)) {
      await p.touchscreen.tap(x, y); await p.waitForTimeout(120);
      if ((await state(p)).tip) return true;
    }
  return false;
}

// Desktop: hover across the stage (a lit product stops the ring), click each product the first time it lights.
async function clickAll(p, name) {
  const s = await stage(p), s0 = await state(p), seen = new Set();
  for (let pass = 0; pass < 2; pass++)
    for (let y = s.top + 0.1 * s.height; y < s.top + 0.95 * s.height; y += s.height / 22)
      for (let x = s.left + 0.05 * s.width; x < s.right; x += s.width / 22) {
        await p.mouse.move(x, y); await p.waitForTimeout(15);
        const on = (await state(p)).on;
        if (!on || seen.has(on)) continue;
        await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(250);
        const st = await state(p);
        assert(st.tip, `${name} ${on}: a click did not open its card`);
        assert.equal(st.name, on, `${name}: a click on ${on} opened ${st.name}`);
        checkOpen(st, s0, name, false); seen.add(on);
        await p.keyboard.press("Escape"); await p.mouse.move(2, s0.head.bottom + 2); await p.waitForTimeout(150);
      }
  return seen;
}

(async () => {
  const b = await webkit.launch();
  let n = 0, total = 0;
  const run = async (name, opts, lang, body) => {
    total++;
    const ctx = await b.newContext(opts), p = await ctx.newPage();
    await p.goto(base + lang); await p.waitForTimeout(6000);
    if (opts.reducedMotion !== "reduce") assert(await p.evaluate(() => document.getElementById("eco").classList.contains("live")), name + ": the 3D scene went live");
    await body(p);
    await ctx.close(); console.log("ok", name); n++;
  };
  const need = (seen, name, min) => {
    assert(seen.has("Viper Games"), `${name}: the car (Viper Games) never opened its card; seen: ${[...seen]}`);
    assert(seen.size >= min, `${name}: only ${seen.size} products answered: ${[...seen]}`);
  };
  try {
    for (const motion of ["no-preference", "reduce"]) for (const lang of motion === "reduce" ? ["", "ru/"] : LANGS) for (const [width, height] of [[390, 844], [430, 932]]) {
      const name = `phone ${motion} ${lang || "en/"} ${width}x${height}`;
      await run(name, { viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, reducedMotion: motion }, lang, async (p) => {
        assert.equal((await state(p)).tip, null, name + ": a card is open 6 s after load with no tap");
        need(await tapAll(p, name), name, 5);
        const h1 = (await state(p)).h1;
        assert(await openOne(p), name + ": no product answered a tap");
        await p.locator(".eco-x").tap(); await p.waitForTimeout(150);
        assert.equal((await state(p)).tip, null, name + ": × did not close the card");
        await openOne(p);
        await p.touchscreen.tap(width / 2, h1.top + 20); await p.waitForTimeout(150); // on the headline
        assert.equal((await state(p)).tip, null, name + ": a tap outside did not close the card");
        await openOne(p);
        await p.keyboard.press("Escape"); await p.waitForTimeout(150);
        assert.equal((await state(p)).tip, null, name + ": Escape did not close the card");
      });
    }
    for (const motion of ["no-preference", "reduce"]) { // iPad landscape: touch, but the desktop layout (no sheet, no ×)
      const name = `tablet touch ${motion} 1180x820`;
      await run(name, { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: motion }, "", async (p) => {
        assert.equal((await state(p)).tip, null, name + ": a card is open 6 s after load with no tap");
        need(await tapAll(p, name, false), name, 5);
      });
    }
    { // a finger just off a small product still opens it (the car at the back of the ring, about 80x33 px); empty space opens nothing
      const name = "tablet touch near the car 1180x820";
      await run(name, { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, "?eco-test", async (p) => {
        const car = await p.evaluate(async () => {
          const st = document.getElementById("eco"), T = st.ecoTest, cam = T.camera, n = T.nodes.find((n) => n.card.querySelector("b")?.textContent === "Viper Games");
          T.turn(2.356); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
          const cv = st.querySelector("canvas").getBoundingClientRect(), v = n.c.clone().project(cam);
          return [cv.left + (v.x + 1) / 2 * cv.width, cv.top + (1 - v.y) / 2 * cv.height];
        });
        await p.touchscreen.tap(car[0], car[1] + 30); await p.waitForTimeout(200); // the car's mesh ends ~17 px below its centre here
        assert.equal((await state(p)).name, "Viper Games", `${name}: a tap 30 px below the car's centre opened ${(await state(p)).name}`);
        await p.keyboard.press("Escape"); await p.waitForTimeout(100);
        const s = await stage(p);
        await p.touchscreen.tap(s.left + 30, s.top + 30); await p.waitForTimeout(200);
        assert.equal((await state(p)).tip, null, `${name}: a tap on empty space opened ${(await state(p)).name}`);
      });
    }
    for (const motion of ["no-preference", "reduce"]) {
      const name = `desktop ${motion} 1440x900`;
      await run(name, { viewport: { width: 1440, height: 900 }, reducedMotion: motion }, "", async (p) => need(await clickAll(p, name), name, 5));
    }
  } finally { await b.close(); }
  console.log(`${n}/${total} passed`);
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
