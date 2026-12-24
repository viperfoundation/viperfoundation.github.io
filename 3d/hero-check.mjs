// Hero check: the live 3D scene never draws over the hero text, and its products stay inside their box.
// For each viewport and language: load the page with ?eco-test, turn the ring a full revolution in 72 steps and project
// every product's bubble (its bounding sphere) to the screen; fail if a hovered bubble (x1.22) crosses the text or a
// resting one leaves the scene's box. ext = the bubbles' reach from the box centre, in poster widths (left right up down). Also saves screenshots at 4 rotation phases.
// Usage: PW=/path/to/node_modules/playwright [CHROME=/path/to/chrome] node 3d/hero-check.mjs http://127.0.0.1:8765 out-dir
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { chromium, webkit } = createRequire(import.meta.url)(process.env.PW || "playwright");
const [base = "http://127.0.0.1:8765", out = "hero-shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const desk = [[2560, 1346], [1920, 1080], [1440, 900], [1280, 720], [1024, 768]];
const langs = (process.env.LANGS ?? ",ru/,uk/,es/,pt-br/").split(","); // LANGS= (empty) = English only; NOPHONE=1 skips the phone, NODESK=1 the desktops
let fails = 0;

async function run(page, name, shots, phone = false) {
  await page.waitForFunction(() => document.getElementById("eco").classList.contains("live") && document.getElementById("eco").ecoTest, null, { timeout: 30000 });
  const res = await page.evaluate(async (shots) => {
    const stage = document.getElementById("eco"), T = stage.ecoTest, cam = T.camera;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const cv = stage.querySelector("canvas").getBoundingClientRect(), box = stage.getBoundingClientRect();
    const text = [...document.querySelectorAll(".hero-copy > *")].map((e) => e.getBoundingClientRect());
    const right = cam.position.clone().set(1, 0, 0).applyQuaternion(cam.quaternion), up = right.clone().set(0, 1, 0).applyQuaternion(cam.quaternion);
    const px = (p) => { const v = p.clone().project(cam); return [cv.left + (v.x + 1) / 2 * cv.width, cv.top + (1 - v.y) / 2 * cv.height]; };
    const hit = (b) => text.some((t) => b[0] < t.right && b[2] > t.left && b[1] < t.bottom && b[3] > t.top);
    const meshRect = (o) => { // the product as drawn: its meshes' boxes projected
      let r = [Infinity, Infinity, -Infinity, -Infinity];
      o.traverse((m) => {
        if (!m.isMesh) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const { min, max } = m.geometry.boundingBox;
        for (let k = 0; k < 8; k++) {
          const [x, y] = px(min.clone().set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(m.matrixWorld));
          r = [Math.min(r[0], x), Math.min(r[1], y), Math.max(r[2], x), Math.max(r[3], y)];
        }
      });
      return r;
    };
    let mBot = -Infinity, crossMesh = 0, cross = 0, out = 0, ext = [Infinity, Infinity, -Infinity, -Infinity];
    const P = cv.height * (18 / 40) / Math.tan((cam.fov * Math.PI) / 360), cx = (box.left + Math.min(box.right, innerWidth)) / 2, cy = (box.top + box.bottom) / 2;
    for (let i = 0; i < 72; i++) {
      T.turn((i / 72) * 2 * Math.PI); await frame();
      for (const n of T.nodes) {
        const [x, y] = px(n.c), r = n.rs;
        const rx = Math.abs(px(n.c.clone().addScaledVector(right, r))[0] - x), ry = Math.abs(px(n.c.clone().addScaledVector(up, r))[1] - y);
        const b = [x - rx, y - ry, x + rx, y + ry], h = [x - rx * 1.22, y - ry * 1.22, x + rx * 1.22, y + ry * 1.22];
        ext = [Math.min(ext[0], b[0]), Math.min(ext[1], b[1]), Math.max(ext[2], b[2]), Math.max(ext[3], b[3])];
        if (hit(h)) cross++;
        const mr = meshRect(n.o); mBot = Math.max(mBot, mr[3]);
        if (hit(mr)) crossMesh++;
        if (b[0] < box.left || b[2] > Math.min(box.right, innerWidth) || b[1] < box.top || b[3] > box.bottom) out++;
      }
    }
    const tr = Math.max(...text.map((t) => t.right)), tb = Math.max(...text.map((t) => t.bottom));
    ext = [(cx - ext[0]) / P, (ext[2] - cx) / P, (cy - ext[1]) / P, (ext[3] - cy) / P].map((e) => e.toFixed(3));
    return { cross, out, crossMesh, mBot: Math.round(mBot), textTop: Math.round(Math.min(...text.map((t) => t.top))), ext, box: [box.left, box.top, box.right, box.bottom].map(Math.round), canvas: [cv.left, cv.top, cv.right, cv.bottom].map(Math.round), textRight: Math.round(tr), textBottom: Math.round(tb) };
  }, shots);
  // Desktop: the bubbles (any turn the user gives a product, hovered) stay off the text and inside the box.
  // Phone (the scene above the copy, unchanged here): the products as drawn stay off the text.
  const bad = phone ? res.crossMesh : res.cross || res.out;
  if (bad) fails++;
  console.log(`${bad ? "FAIL" : "ok  "} ${name} bubble: cross=${res.cross} out=${res.out}, mesh: cross=${res.crossMesh} bottom=${res.mBot} (text top ${res.textTop}), ext=${res.ext} box=${res.box} canvas=${res.canvas} text.right=${res.textRight} text.bottom=${res.textBottom}`);
  if (shots) for (let k = 0; k < 4; k++) {
    await page.evaluate((a) => document.getElementById("eco").ecoTest.turn(a), (k / 4) * 2 * Math.PI);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${name}-p${k}.png` });
  }
}

const cb = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const [w, h] of process.env.NODESK ? [] : desk) for (const l of langs) {
  const page = await cb.newPage({ viewport: { width: w, height: h } });
  await page.goto(`${base}/${l}?eco-test`, { waitUntil: "load" });
  await run(page, `${l.replace("/", "") || "en"}-${w}x${h}`, l === "" || l === "ru/");
  await page.close();
}
await cb.close();

const wb = await webkit.launch();
for (const [w, h] of process.env.NOPHONE ? [] : [[390, 844], [430, 932]]) for (const l of langs) {
  const ctx = await wb.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${base}/${l}?eco-test`, { waitUntil: "load" });
  await run(page, `${l.replace("/", "") || "en"}-${w}x${h}`, l === "" || l === "ru/", true);
  await ctx.close();
}
await wb.close();
console.log(fails ? `${fails} FAILED` : "all ok");
process.exit(fails ? 1 : 0);
