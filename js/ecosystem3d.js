// Hero ecosystem, live: the Viper eye in the middle, one Blender model per product (3d/ecosystem.glb, made by
// 3d/ecosystem.py) circling it on a ring that stands for TON, each tied to the eye by a light link. Comic look: toon
// shading in three flat bands and an ink outline (inverted hull, constant width on screen).
// Hover lights a product; a click or tap opens its card (a copy of its card from the list under the stage) next to it; hovering or focusing a card in the
// list lights up its product. Product names and texts come from those cards, so this file has no strings.
// The page imports the bundle (js/ecosystem3d.min.js, i18n/build-3d.sh) after its first paint, only with WebGL and
// motion allowed; until the first live frame the poster stands in (img/ecosystem/eco-*.webp, the same camera and the
// same first pose, see vf-rebuild/tools/eco-lottie/export.js). Otherwise the page runs js/eco.js (the Lottie) instead.
import * as THREE from "three";
import { GLTFLoader } from "./three-0.187.0/examples/jsm/loaders/GLTFLoader.js";

const stage = document.getElementById("eco");
if (stage) start().catch((err) => console.warn("Ecosystem 3D:", err));

// Ink outline: the mesh again, back faces only, pushed out along the normal in view space (width ~ px, not metres).
function outlineMaterial(px) {
  const m = new THREE.MeshBasicMaterial({ color: 0x020504, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.ow = { value: px };
    s.vertexShader = "uniform float ow;\n" + s.vertexShader.replace("#include <project_vertex>",
      "vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\n" +
      "mvPosition.xyz += normalize(normalMatrix * normal) * ow * -mvPosition.z;\n" +
      "gl_Position = projectionMatrix * mvPosition;");
  };
  return m;
}

// glTF PBR -> toon: same colour, emission and vertex colours, three flat light bands.
function toonify(root, ink) {
  const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  const made = new Map();
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const s = o.material;
    if (!made.has(s)) made.set(s, new THREE.MeshToonMaterial({ color: s.color, map: s.map, emissive: s.emissive, emissiveMap: s.emissiveMap,
      emissiveIntensity: Math.min(s.emissiveIntensity, 1.5), vertexColors: s.vertexColors, gradientMap: ramp }));
    o.material = made.get(s);
    const hull = new THREE.Mesh(o.geometry, ink);
    hull.raycast = () => {};
    o.add(hull);
  }
}

async function start() {
  const gltf = await new GLTFLoader().loadAsync(new URL("../3d/ecosystem.glb", import.meta.url).href);
  // Phone layout (the stage under the headline) = the poster's tall view: camera higher up, products 1.3x; the same switch as the poster's <source>.
  const small = matchMedia("(max-width:820px)").matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute("aria-hidden", "true"); // the cards under the stage carry the same content
  renderer.domElement.className = "eco-gl";
  stage.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(4, 6, 5);
  scene.add(sun, new THREE.HemisphereLight(0xd8fff0, 0x0b1a16, 1.4));
  toonify(gltf.scene, outlineMaterial(small ? 0.0042 : 0.0026));
  scene.add(gltf.scene);

  const ACCENT = 0x3ed9a4, TON = 0x0098ea, R = 2.9, PLANE = -0.35;
  const core = gltf.scene.getObjectByName("core"), ton = gltf.scene.getObjectByName("ton");
  core.scale.setScalar(1.3); core.position.y = 0.2;
  ton.position.set(0, -0.45, 1.05);

  // TON: a blue ring the products ride on, a fainter inner ring and a soft glow on the plane.
  const ring = (r, color, opacity) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 160), new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    m.rotation.x = Math.PI / 2; m.position.y = PLANE; scene.add(m); return m;
  };
  ring(R, TON, 0.9); ring(R * 0.55, ACCENT, 0.35);
  const gc = document.createElement("canvas"); gc.width = gc.height = 128;
  const g = gc.getContext("2d"), rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, "rgba(62,217,164,.35)"); rg.addColorStop(0.6, "rgba(0,152,234,.08)"); rg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.6, R * 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = PLANE - 0.01; scene.add(glow);

  // Dust: a few hundred faint points around the scene for depth (the Lottie's seed, so the poster's dust stays put).
  const N = small ? 140 : 360, dust = new Float32Array(N * 3);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < N; i++) { const a = rnd() * 6.283, r = 3 + rnd() * 6; dust.set([Math.cos(a) * r, -2 + rnd() * 6, Math.sin(a) * r - 2], i * 3); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  scene.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: ACCENT, size: 0.03, transparent: true, opacity: 0.5, depthWrite: false })));

  // Products, in the order of the cards; the first (Viper Messenger) starts at the front.
  const cards = [...document.querySelectorAll(".eco-card[data-node]")];
  const pulseGeo = new THREE.SphereGeometry(0.035, 8, 6);
  const nodes = cards.map((card) => ({ card, o: gltf.scene.getObjectByName(card.dataset.node) })).filter((n) => n.o);
  nodes.forEach((n, i) => {
    n.a = Math.PI / 2 - (i * 2 * Math.PI) / nodes.length;
    n.k = 1; // current scale factor (hover grows it)
    n.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.35 }));
    n.pulse = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, blending: THREE.AdditiveBlending }));
    scene.add(n.line, n.pulse);
  });

  // Each product has its own invisible sphere: the one drawn round it (its bounding sphere). Drag a product and it
  // turns inside that sphere like a trackball: the point you grabbed follows the pointer over the sphere (off the
  // sphere, its edge under the pointer), so where you let go is where it stops. A throw keeps spinning and slows down
  // slowly. Turning about the sphere's centre, it never leaves the sphere and never leaves its place on the ring.
  const box = new THREE.Box3(), bs = new THREE.Sphere();
  nodes.forEach((n) => {
    n.o.position.set(0, 0, 0); n.o.rotation.set(0, 0, 0); n.o.scale.setScalar(1); n.o.updateMatrixWorld(true);
    box.setFromObject(n.o).getBoundingSphere(bs);
    n.cl = bs.center.clone(); n.r0 = bs.radius; // centre in the product's own space, radius at scale 1
    n.q = new THREE.Quaternion(); n.w = new THREE.Vector3(); n.c = new THREE.Vector3(); n.rs = n.r0; n.slot = new THREE.Vector3();
  });
  const DAMP = 2.2, WMAX = 9, oc = new THREE.Vector3(), hitP = new THREE.Vector3(), dq = new THREE.Quaternion(), tmp = new THREE.Vector3();
  const gP0 = new THREE.Vector3(), gPrev = new THREE.Vector3(), gQ0 = new THREE.Quaternion();
  let grab = null, gT = 0;
  function spinFree(n, dt) {
    if (n === grab) return; // the pointer holds it
    const w = n.w.length();
    if (w < 1e-3) return;
    n.q.premultiply(dq.setFromAxisAngle(tmp.copy(n.w).divideScalar(w), w * dt));
    n.w.multiplyScalar(Math.exp(-dt / DAMP)); // slows down slowly
  }
  // Pointer -> unit direction from the grabbed product's sphere centre to the point under the pointer.
  function sphereDir(e, out) {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const c = grab.c;
    oc.copy(ray.ray.origin).sub(c);
    const b = oc.dot(ray.ray.direction), disc = b * b - (oc.lengthSq() - grab.rs * grab.rs);
    if (disc >= 0) hitP.copy(ray.ray.direction).multiplyScalar(-b - Math.sqrt(disc)).add(ray.ray.origin); // front of the sphere
    else ray.ray.closestPointToPoint(c, hitP); // outside it: the sphere's edge under the pointer
    return out.copy(hitP).sub(c).normalize();
  }
  function grabTo(e) {
    sphereDir(e, tmp);
    grab.q.copy(gQ0).premultiply(dq.setFromUnitVectors(gP0, tmp));
    const now = performance.now(), ddt = Math.max(now - gT, 1) / 1000, ang = gPrev.angleTo(tmp);
    if (ang > 1e-5) { oc.crossVectors(gPrev, tmp).normalize().multiplyScalar(ang / ddt); grab.w.lerp(oc, 0.5).clampLength(0, WMAX); }
    gPrev.copy(tmp); gT = now;
  }

  // Card next to the product: a copy of its card from the list (a real link).
  let tip = null, hot = null, pinned = false, xb = null;
  const layer = document.createElement("div"); layer.className = "eco-tips"; document.body.append(layer);
  function show(n, withTip) {
    hot = n;
    cards.forEach((c) => c.classList.toggle("on", !!n && c === n.card));
    if (tip) { tip.remove(); tip = null; }
    if (xb) { xb.remove(); xb = null; }
    if (n && withTip) {
      tip = n.card.cloneNode(true);
      tip.classList.add("eco-tip"); tip.classList.remove("on", "big", "wide", "play");
      tip.removeAttribute("id"); tip.removeAttribute("style"); // a compact card: no bento sizing, no duplicate id
      tip.querySelectorAll(".peek").forEach((e) => e.remove());
      tip.tabIndex = -1; // the same link is in the list for keyboard users
      layer.append(tip); // a body-level layer above the headline and the header
      if (small) { // a phone: the card is a sheet over the stage with its own × (a sibling: no button inside the card's link)
        xb = document.createElement("button"); xb.type = "button"; xb.className = "eco-x"; xb.textContent = "×";
        xb.setAttribute("aria-label", stage.dataset.close || "Close");
        xb.addEventListener("click", () => { pinned = false; show(null); });
        layer.append(xb);
      }
      place(); // in its spot from the first frame
    }
    stage.style.cursor = n ? "pointer" : "";
  }

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), gaze = new THREE.Vector2(), look = new THREE.Vector3();
  function pick(e, exact) {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    let best = null, d = Infinity;
    for (const n of nodes) { // the product's invisible bubble counts, not only its mesh
      if (ray.ray.distanceSqToPoint(n.c) > n.rs * n.rs) continue;
      const h = exact ? ray.intersectObject(n.o, true)[0]?.distance : ray.ray.origin.distanceTo(n.c); // a finger: the product itself
      if (h < d) { d = h; best = n; }
    }
    if (best || !exact) return best;
    // A finger missed every product: the nearest one whose drawn box on screen is within 22 px (the car at the back is ~33 px tall)
    d = 22;
    for (const n of nodes) {
      box.setFromObject(n.o);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        v.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(camera);
        const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      const g = Math.hypot(Math.max(x0 - e.clientX, 0, e.clientX - x1), Math.max(y0 - e.clientY, 0, e.clientY - y1));
      if (g < d) { d = g; best = n; }
    }
    return best;
  }
  // Drag spins the ring; on release it keeps the throw and slows down slowly (TAU), back to the idle orbit.
  let spin = 0, spinTo = 0, x0 = null, s0 = 0, moved = false, vel = 0, lastX = 0, lastT = 0;
  const TAU = 2.5, VMAX = 3;
  let y0 = 0, t0 = 0;
  // A press on a product counts even where the headline's box lies over the scene (the car on desktop): anything but a control.
  const sceneHit = (e) => stage.contains(e.target) || (!e.target.closest("a, button, input, textarea, select, summary, label, .eco-tips") && !!pick(e, e.pointerType !== "mouse"));
  addEventListener("pointerdown", (e) => {
    if (e.target.closest(".eco-tip") || !sceneHit(e)) return;
    x0 = lastX = e.clientX; y0 = e.clientY; t0 = lastT = gT = performance.now(); s0 = spinTo; moved = false; vel = 0;
    grab = pick(e); if (grab) { grab.w.set(0, 0, 0); sphereDir(e, gP0); gPrev.copy(gP0); gQ0.copy(grab.q); }
  });
  addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    gaze.set(THREE.MathUtils.clamp((e.clientX - r.left) / r.width - 0.5, -1, 1), THREE.MathUtils.clamp((e.clientY - r.top) / r.height - 0.5, -1, 1));
    if (x0 !== null && grab) {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) > 6) { moved = true; stage.classList.add("drag"); }
      if (moved) grabTo(e);
      return;
    }
    if (x0 !== null) {
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 6) {
        moved = true; spinTo = s0 + dx * 0.006; stage.classList.add("drag");
        const now = performance.now(), ddt = Math.max(now - lastT, 1) / 1000;
        vel = THREE.MathUtils.clamp(vel * 0.6 + 0.4 * ((e.clientX - lastX) * 0.006) / ddt, -VMAX, VMAX); lastX = e.clientX; lastT = now;
      }
      return;
    }
    if (e.pointerType !== "mouse" || pinned || e.target.closest(".eco-tip")) return;
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside && !tip) return; // a card in the list may be lighting its product
    const n = inside ? pick(e) : null;
    if (n !== hot) show(n, false); // hover only lights the product and stops the ring; the card opens on a click
  });
  addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    x0 = null; stage.classList.remove("drag");
    if (performance.now() - lastT > 120) vel = 0; // held still before letting go: no throw
    if (grab) { const g = grab; grab = null; if (performance.now() - gT > 120) g.w.set(0, 0, 0); if (moved) return; } // held still: it stops right there
    if (moved) return;
    const touch = e.pointerType !== "mouse";
    if (touch && (performance.now() - t0 > 500 || Math.hypot(dx, dy) > 10)) return; // a finger opens a card only by a short, still tap: not a scroll start, not a long press
    const n = pick(e, touch);
    if (touch && n) { // the click that follows this tap lands on whatever is under the finger now: not on the card that just opened there
      const ac = new AbortController(); setTimeout(() => ac.abort(), 600);
      addEventListener("click", (c) => { if (c.target.closest?.(".eco-tip, .eco-x")) { c.preventDefault(); c.stopPropagation(); } ac.abort(); }, { capture: true, signal: ac.signal });
    }
    pinned = !!n; show(n, true); // a click opens the card (its link goes on); a click on empty space closes it
  });
  addEventListener("pointercancel", () => { x0 = null; grab = null; stage.classList.remove("drag"); }); // the page took the touch (a scroll): no tap, no stale drag
  addEventListener("pointerdown", (e) => { // a tap anywhere off the stage and off the card closes it (a mouse keeps the desktop behaviour)
    if (tip && e.pointerType !== "mouse" && !sceneHit(e) && !e.target.closest(".eco-tips")) { pinned = false; show(null); }
  });
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !pinned && !e.relatedTarget?.closest?.(".eco-tip")) show(null); }); // onto the card is not leaving
  nodes.forEach((n) => {
    const on = () => { pinned = false; show(n, false); }, off = () => { if (hot === n && !tip) show(null); };
    n.card.addEventListener("mouseenter", on); n.card.addEventListener("focus", on);
    n.card.addEventListener("mouseleave", off); n.card.addEventListener("blur", off);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && hot) { pinned = false; show(null); } });

  // Camera: the poster's view (40 mm lens, 36 mm sensor across the poster's width P), so the poster fades into the live
  // scene without a jump. Phones: P = the stage width. Wide screens: the stage is its own box beside the text and P is
  // the largest poster whose products (their bubbles, over a full turn) fit the box; the same min() as .eco-poster.
  // Tall (phone) stages look from higher up.
  let w = 0, h = 0, cw = 0, ch = 0, ox = 0, oy = 0, P = 0;
  const FOV = 2 * Math.atan(18 / 40);
  function fit() {
    // The stage is the framing (the poster's box); the canvas may be wider (full hero width) and only shows more around it.
    w = stage.clientWidth; h = stage.clientHeight;
    const cr = renderer.domElement.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    cw = Math.round(cr.width) || w; ch = Math.round(cr.height) || h; ox = Math.round(sr.left - cr.left); oy = Math.round(sr.top - cr.top);
    renderer.setSize(cw, ch, false);
    const aspect = w / h, tall = small;
    P = small ? w : Math.min(w * 1.03, h * 1.62); // the bubbles reach 0.446 P left and right, 0.284 P up and down (3d/hero-check.mjs): 92% of the box
    camera.aspect = aspect;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(FOV / 2) * h / P)); // the lens spans the poster's width
    camera.position.set(0, tall ? 6.3 : 4.7, tall ? 5.3 : 9.3);
    camera.lookAt(0, -0.35, 0);
    camera.setViewOffset(w, h, -ox, -oy, cw, ch); // calls updateProjectionMatrix
  }
  const ro = new ResizeObserver(fit); ro.observe(stage); ro.observe(renderer.domElement); // the canvas can resize alone (100vw on tablets)
  fit();

  // Tip beside, above or below the product: the spot inside the stage that covers neither the eye nor the product.
  const v = new THREE.Vector3();
  const toStage = (p) => { v.copy(p).project(camera); return [(v.x * 0.5 + 0.5) * cw - ox, (-v.y * 0.5 + 0.5) * ch - oy]; };
  const head = document.querySelector("header"), h1 = document.getElementById("hero-h");
  const above = (dy) => toStage(v.copy(hot.o.position).setY(hot.o.position.y + dy * hot.k));
  function place() {
    const [cx, cy] = above(0);
    const sr = stage.getBoundingClientRect(); // the layer is fixed to the viewport: stage coordinates + the stage's offset
    if (small) { // a sheet over the stage only: full width, on the half without the product, clear of the header and the headline
      tip.classList.add("pin"); const up = cy > h / 2;
      const L = Math.max(sr.left, 0), R = Math.min(sr.right, innerWidth); // the visible part of the stage
      const T = Math.max(sr.top, head ? head.getBoundingClientRect().bottom : 0) + 12, B = Math.min(sr.bottom, h1 ? h1.getBoundingClientRect().top : sr.bottom) - 12;
      tip.style.width = R - L - 24 + "px"; tip.style.left = (L + R) / 2 + "px"; tip.style.bottom = "auto";
      const th = tip.offsetHeight;
      if (B - T < th) { pinned = false; show(null); return; } // scrolled so far there is no room: close rather than cover the text
      const y = up ? T : B - th;
      tip.style.top = y + "px"; xb.style.left = R - 12 - 44 + "px"; xb.style.top = y + "px"; return;
    }
    const tw = tip.offsetWidth, th = tip.offsetHeight, [, top] = above(0.75), [, bot] = above(-0.55);
    const d = 0.7 * hot.k * (P / 1080) * 90, [ex, ey] = toStage(core.position), er = Math.min(w, h) * 0.14;
    const hb = Math.max(12, (head ? head.getBoundingClientRect().bottom : 0) - sr.top + 12); // the stage starts under the sticky header
    const fitIn = (l, t) => [Math.max(w * 0.12, Math.min(w - 12 - tw, l)), Math.max(hb, Math.min(h - 12 - th, t))]; // clear of the faded edge under the headline, below the header
    const over = (l, t, x0, y0, x1, y1) => Math.max(0, Math.min(l + tw, x1) - Math.max(l, x0)) * Math.max(0, Math.min(t + th, y1) - Math.max(t, y0));
    let best = null;
    for (const [l, t] of [[cx + d, cy - th / 2], [cx - d - tw, cy - th / 2], [cx - tw / 2, top - th - 8], [cx - tw / 2, bot + 8]]) {
      const [L, T] = fitIn(l, t), cost = over(L, T, ex - er, ey - er, ex + er, ey + er) * 2 + over(L, T, cx - d, top, cx + d, bot);
      if (!best || cost < best[2]) best = [L, T, cost];
    }
    tip.style.translate = "0 0"; tip.style.left = sr.left + best[0] + "px"; tip.style.top = sr.top + best[1] + "px";
  }

  // Test hook (?eco-test, 3d/hero-check.mjs): turn the ring and read the products' bubbles.
  if (/[?&]eco-test\b/.test(location.search)) stage.ecoTest = { camera, nodes, turn: (a) => { spin = spinTo = a; vel = 0; } };

  let on = true;
  new IntersectionObserver((e) => { on = e[0].isIntersecting; if (on) loop(); else if (tip) show(null); }).observe(stage);
  addEventListener("scroll", () => { if (tip) place(); }, { passive: true }); // the card is fixed: follow the stage
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loop(); });

  const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  let t = 0, raf = 0, first = true, last = performance.now();
  const grow = small ? 1.3 : 1; // bigger products on phones
  function loop() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (!on || document.hidden) return;
    const dt = first ? 0 : Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;
    if (hot) vel = 0; // the pointer on a bubble stops the ring, the throw too
    if (x0 === null) { spinTo += vel * dt; vel *= Math.exp(-dt / TAU); } // the throw fades out slowly
    if (!hot && x0 === null) spinTo += dt * 0.09; // the orbit stops while a product is lit
    spin += (spinTo - spin) * Math.min(1, dt * 6);
    const tilt = Math.atan2(camera.position.y, camera.position.z) * 0.5; // lean the products toward the camera
    nodes.forEach((n, i) => {
      const a = n.a + spin;
      spinFree(n, dt);
      n.slot.set(Math.cos(a) * R, 0.1, Math.sin(a) * R);
      n.o.rotation.set(-tilt, Math.sin(t * 0.5 + i) * 0.35, 0, "YXZ"); // faces the viewer, swaying a little
      n.k += ((hot === n ? 1.22 : 1) - n.k) * Math.min(1, dt * 8);
      const sc = n.k * grow;
      n.o.scale.setScalar(sc); n.rs = n.r0 * sc;
      n.c.copy(n.cl).multiplyScalar(sc).applyQuaternion(n.o.quaternion).add(n.slot); // sphere centre where the layout puts it
      n.o.quaternion.premultiply(n.q); // the user's turn, about that centre
      n.o.position.copy(n.c).sub(tmp.copy(n.cl).multiplyScalar(sc).applyQuaternion(n.o.quaternion));
      const p = n.line.geometry.attributes.position;
      p.setXYZ(0, core.position.x, core.position.y, core.position.z);
      p.setXYZ(1, n.o.position.x, n.o.position.y, n.o.position.z); p.needsUpdate = true;
      n.line.material.opacity = hot === n ? 0.95 : hot ? 0.15 : 0.35;
      const f = (t * 0.35 + i / nodes.length) % 1; // a pulse runs from the product into the eye
      n.pulse.position.lerpVectors(n.o.position, core.position, f);
      n.pulse.material.opacity = Math.sin(f * Math.PI) * (hot && hot !== n ? 0.3 : 1);
    });
    // The eye looks at the viewer and follows the pointer, or glances at the lit product (first frame: straight at the viewer, as on the poster).
    look.set(camera.position.x + gaze.x * 7, camera.position.y - gaze.y * 5, camera.position.z);
    const target = hot ? v.copy(hot.o.position).lerp(camera.position, 0.6) : look;
    m4.lookAt(target, core.position, up); // Object3D.lookAt points +Z at the target; Matrix4.lookAt(eye, target) builds the same with swapped args
    q.setFromRotationMatrix(m4);
    if (first) core.quaternion.copy(q); else core.quaternion.slerp(q, Math.min(1, dt * 4));
    ton.rotation.y += dt * 0.6;
    if (tip) place();
    renderer.render(scene, camera);
    if (first) { first = false; stage.classList.add("live"); }
    raf = requestAnimationFrame(frame);
  }
  loop();
}
