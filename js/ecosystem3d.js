// Hero ecosystem, live: the Viper eye in the middle, one Blender model per product (3d/ecosystem.glb, made by
// 3d/ecosystem.py) circling it on a ring that stands for TON, each tied to the eye by a light link. Comic look: toon
// shading in three flat bands and an ink outline (inverted hull, constant width on screen).
// Hover or tap a product: its card from the list under the stage shows next to it; hovering or focusing a card in the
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

  // Card next to the product: a copy of its card from the list (a real link).
  let tip = null, hot = null, pinned = false;
  function show(n, withTip) {
    hot = n;
    cards.forEach((c) => c.classList.toggle("on", !!n && c === n.card));
    if (tip) { tip.remove(); tip = null; }
    if (n && withTip) {
      tip = n.card.cloneNode(true);
      tip.classList.add("eco-tip"); tip.classList.remove("on", "big", "wide", "play");
      tip.removeAttribute("id"); tip.removeAttribute("style"); // a compact card: no bento sizing, no duplicate id
      tip.querySelectorAll(".peek").forEach((e) => e.remove());
      tip.tabIndex = -1; // the same link is in the list for keyboard users
      stage.append(tip);
    }
    stage.style.cursor = n ? "pointer" : "";
  }

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), gaze = new THREE.Vector2(), look = new THREE.Vector3();
  function pick(e) {
    const r = stage.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    let best = null, d = Infinity;
    for (const n of nodes) { const h = ray.intersectObject(n.o, true)[0]; if (h && h.distance < d) { d = h.distance; best = n; } }
    return best;
  }
  let spin = 0, spinTo = 0, x0 = null, s0 = 0, moved = false;
  stage.addEventListener("pointerdown", (e) => { if (e.target.closest(".eco-tip")) return; x0 = e.clientX; s0 = spinTo; moved = false; });
  addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    gaze.set(THREE.MathUtils.clamp((e.clientX - r.left) / r.width - 0.5, -1, 1), THREE.MathUtils.clamp((e.clientY - r.top) / r.height - 0.5, -1, 1));
    if (x0 !== null) {
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 6) { moved = true; spinTo = s0 + dx * 0.006; stage.classList.add("drag"); }
      return;
    }
    if (e.pointerType !== "mouse" || pinned || e.target.closest(".eco-tip")) return;
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside && !tip) return; // a card in the list may be lighting its product
    const n = inside ? pick(e) : null;
    if (n !== hot) show(n, true);
  });
  addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    x0 = null; stage.classList.remove("drag");
    if (moved) return;
    const n = pick(e);
    if (e.pointerType === "mouse" && n) { n.card.click(); return; } // the card is already showing: go where it points
    pinned = !!n; show(n, true);
  });
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !pinned) show(null); });
  nodes.forEach((n) => {
    const on = () => { pinned = false; show(n, false); }, off = () => { if (hot === n && !tip) show(null); };
    n.card.addEventListener("mouseenter", on); n.card.addEventListener("focus", on);
    n.card.addEventListener("mouseleave", off); n.card.addEventListener("blur", off);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && hot) { pinned = false; show(null); } });

  // Camera: the poster's view (40 mm lens, 36 mm sensor across the width), so the poster fades into the live scene
  // without a jump. Tall (phone) stages look from higher up.
  let w = 0, h = 0;
  const FOV = 2 * Math.atan(18 / 40);
  function fit() {
    w = stage.clientWidth; h = stage.clientHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h, tall = small;
    camera.aspect = aspect;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(FOV / 2) / aspect)); // the lens spans the width
    camera.position.set(0, tall ? 6.3 : 4.7, tall ? 5.3 : 9.3);
    camera.lookAt(0, -0.35, 0);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(fit).observe(stage);
  fit();

  // Tip beside, above or below the product: the spot inside the stage that covers neither the eye nor the product.
  const v = new THREE.Vector3();
  const toStage = (p) => { v.copy(p).project(camera); return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h]; };
  const above = (dy) => toStage(v.copy(hot.o.position).setY(hot.o.position.y + dy * hot.k));
  function place() {
    const [cx, cy] = above(0);
    if (small) { tip.style.left = "50%"; tip.classList.add("pin"); tip.classList.toggle("up", cy > h / 2); return; } // full width, on the half without the product
    const tw = tip.offsetWidth, th = tip.offsetHeight, [, top] = above(0.75), [, bot] = above(-0.55);
    const d = 0.7 * hot.k * (w / 1080) * 90, [ex, ey] = toStage(core.position), er = Math.min(w, h) * 0.14;
    const fitIn = (l, t) => [Math.max(w * 0.12, Math.min(w - 12 - tw, l)), Math.max(12, Math.min(h - 12 - th, t))]; // clear of the faded edge under the headline
    const over = (l, t, x0, y0, x1, y1) => Math.max(0, Math.min(l + tw, x1) - Math.max(l, x0)) * Math.max(0, Math.min(t + th, y1) - Math.max(t, y0));
    let best = null;
    for (const [l, t] of [[cx + d, cy - th / 2], [cx - d - tw, cy - th / 2], [cx - tw / 2, top - th - 8], [cx - tw / 2, bot + 8]]) {
      const [L, T] = fitIn(l, t), cost = over(L, T, ex - er, ey - er, ex + er, ey + er) * 2 + over(L, T, cx - d, top, cx + d, bot);
      if (!best || cost < best[2]) best = [L, T, cost];
    }
    tip.style.translate = "0 0"; tip.style.left = best[0] + "px"; tip.style.top = best[1] + "px";
  }

  let on = true;
  new IntersectionObserver((e) => { on = e[0].isIntersecting; if (on) loop(); }).observe(stage);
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
    if (!hot && x0 === null) spinTo += dt * 0.09; // the orbit stops while a product is lit
    spin += (spinTo - spin) * Math.min(1, dt * 6);
    const tilt = Math.atan2(camera.position.y, camera.position.z) * 0.5; // lean the products toward the camera
    nodes.forEach((n, i) => {
      const a = n.a + spin;
      n.o.position.set(Math.cos(a) * R, 0.1 + Math.sin(t * 1.1 + i * 1.7) * 0.12, Math.sin(a) * R);
      n.o.rotation.set(-tilt, Math.sin(t * 0.5 + i) * 0.35, 0, "YXZ"); // faces the viewer, swaying a little
      n.k += ((hot === n ? 1.22 : 1) - n.k) * Math.min(1, dt * 8);
      n.o.scale.setScalar(n.k * grow);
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
