// Viper Browser showcase: a laptop and a phone (Blender models, 3d/devices.glb) with live pages on their screens.
// The screens are real DOM (iframes of 3d/os/mac.html and 3d/os/iphone.html) placed with CSS3DRenderer behind a
// transparent WebGL canvas; the screen meshes punch holes in the canvas so the pages show through and take clicks.
// Each page gets its whole camera projection as ONE transform in a flat layer (no CSS3DRenderer, no preserve-3d):
// WebKit can flatten a preserve-3d chain, and then the pages drew mirrored and skewed off the screens.
// The page imports the bundle (js/devices3d.min.js, i18n/build-3d.sh) when the stage nears the viewport; it starts when
// the stage is on screen. Reduced motion or no WebGL keeps the static poster image.
import * as THREE from "three";
import { GLTFLoader } from "./three-0.187.0/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "./three-0.187.0/examples/jsm/environments/RoomEnvironment.js";
const stage = document.getElementById("d3");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const gl = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } })();

if (stage && !still && gl && "IntersectionObserver" in window) {
  const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { io.disconnect(); start().catch((err) => console.warn("3D showcase:", err)); } }, { rootMargin: "300px" });
  io.observe(stage);
}

async function start() {
  const here = (p) => new URL(p, import.meta.url).href;
  const hl = (document.documentElement.lang || "en").toLowerCase(), lang = hl.startsWith("pt") ? "pt-br" : hl.slice(0, 2); // en|ru|uk|es|pt-br
  const gltf = await new GLTFLoader().loadAsync(here("../3d/devices.glb"));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 10, 5000);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(300, 800, 600);
  scene.add(sun);
  const css = document.createElement("div");
  css.className = "d3-css";
  css.style.overflow = "hidden";
  stage.append(css, renderer.domElement);

  // Models are in metres; scale to millimetres so CSS3D works with sane pixel numbers.
  const world = new THREE.Group();
  world.scale.setScalar(1000);
  world.add(gltf.scene);
  scene.add(world);
  const node = (n) => gltf.scene.getObjectByName(n);
  const hinge = node("LidHinge"), laptop = node("Laptop"), phone = node("Phone");
  // Turn the phone toward the viewer and tilt it back a little, so its screen reads face-on.
  phone.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), 0.25);
  phone.rotateX(-0.12);

  // Soft contact shadow under both devices.
  const sc = document.createElement("canvas"); sc.width = sc.height = 128;
  const g = sc.getContext("2d"), rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, "rgba(0,0,0,.45)"); rg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0.05, -0.0005, 0.01);
  gltf.scene.add(shadow);

  // A screen: hole in the WebGL canvas + a DOM page of w x h CSS px on the same plane.
  const hole = new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending });
  function screen(name, url, w, h, title) {
    const mesh = node(name);
    mesh.material = hole;
    mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox, c = b.getCenter(new THREE.Vector3());
    const box = document.createElement("div");
    box.className = "d3-screen";
    box.style.cssText = "position:absolute;left:0;top:0;transform-origin:0 0"; // inline, not in the pages' CSS: an HTML and a bundle from different deploys still agree
    box.style.width = w + "px"; box.style.height = h + "px";
    // The page is a rectangle behind a canvas that is see-through around the body: round it like the screen mesh, or its corners show past a rounded screen.
    const pos = mesh.geometry.attributes.position, bw = b.max.x - b.min.x;
    const r = (y) => { let tx = 0; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - y) < 1e-6) tx = Math.max(tx, Math.abs(pos.getX(i) - c.x)); return ((bw / 2 - tx) / bw) * w + "px"; };
    const rt = r(b.max.y), rb = r(b.min.y); // top and bottom edges apart: the laptop screen rounds only its top
    box.style.borderRadius = `${rt} ${rt} ${rb} ${rb}`; box.style.overflow = "hidden";
    const f = document.createElement("iframe");
    f.title = title; f.width = w; f.height = h; f.loading = "lazy";
    box.append(f);
    const o = new THREE.Object3D(); // the page's plane: 1 unit = 1 CSS px, centred on the screen
    css.append(box);
    o.position.set(c.x, c.y, b.max.z + 0.00002);
    o.scale.setScalar((b.max.x - b.min.x) / w);
    mesh.add(o);
    return { box, f, url, o, w, h, on: false };
  }
  node("Island").material = new THREE.MeshBasicMaterial({ color: 0x000000 }); // the glossy PBR island mirrored the environment as a white oval up close
  const mac = screen("Screen", here("../3d/os/mac.html?lang=" + lang), 1440, 900, stage.dataset.macTitle || "Mini macOS demo");
  const ios = screen("PhoneScreen", here("../3d/os/iphone.html?lang=" + lang), 390, 844, stage.dataset.iphoneTitle || "Mini iOS demo");
  // Page transform = viewport centre * perspective * camera (y down) * page plane, the same product CSS3DRenderer builds
  // across nested preserve-3d elements, here on the page itself.
  // Touch screens get the best 2D (affine) fit of the projected corners instead: phone in-app WebKit drew the 3D pages
  // mirrored and skewed, and a 2D matrix draws the same everywhere. The perspective it drops is under 1 px per corner
  // on a 390 px phone (3.4 px at one corner for a three-corner fit, measured 2026-12-24).
  // Desktop WebKit gets it too: without GPU compositing (headless) it dropped the perspective and drew the pages small at
  // the stage's top left, and no API tells it from GPU Safari, which draws the 3D right. The fit costs up to 2.7 px at
  // rest and 16 px at the far end of a drag on a 500 px laptop screen (Chromium, measured 2026-12-24).
  const ua = navigator.userAgent, webkit = /AppleWebKit/.test(ua) && !/Chrom|Android/.test(ua);
  const flip = new THREE.Matrix4().makeScale(1, -1, 1), pm = new THREE.Matrix4(), flat = webkit || matchMedia("(pointer: coarse)").matches;
  const pc = [0, 1, 2, 3].map(() => new THREE.Vector3());
  let vw = 1, vh = 1; // stage size, set in fit()
  function place(s) {
    const fl = vh / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    pm.copy(flip).multiply(camera.matrixWorldInverse).multiply(s.o.matrixWorld).multiply(flip);
    let t;
    if (flat) {
      // corners 0 (0,0) 1 (w,0) 2 (0,h) 3 (w,h) -> stage px; least-squares affine for a rectangle's four corners
      const p = pc.map((v, i) => { v.set(i & 1 ? s.w / 2 : -s.w / 2, i & 2 ? s.h / 2 : -s.h / 2, 0).applyMatrix4(pm); const k = fl / -v.z; return v.set(vw / 2 + v.x * k, vh / 2 + v.y * k, 0); });
      const ux = (p[1].x - p[0].x + p[3].x - p[2].x) / (2 * s.w), uy = (p[1].y - p[0].y + p[3].y - p[2].y) / (2 * s.w);
      const vx = (p[2].x - p[0].x + p[3].x - p[1].x) / (2 * s.h), vy = (p[2].y - p[0].y + p[3].y - p[1].y) / (2 * s.h);
      const ox = (p[0].x + p[1].x + p[2].x + p[3].x) / 4 - (ux * s.w + vx * s.h) / 2, oy = (p[0].y + p[1].y + p[2].y + p[3].y) / 4 - (uy * s.w + vy * s.h) / 2;
      t = `matrix(${[ux, uy, vx, vy, ox, oy].map((v) => +v.toFixed(6)).join(",")})`;
    } else t = `translate(${vw / 2}px,${vh / 2}px) perspective(${fl}px) translateZ(${fl}px) matrix3d(${pm.elements.map((v) => +v.toFixed(6)).join(",")}) translate(${-s.w / 2}px,${-s.h / 2}px)`;
    if (s.t !== t) s.box.style.transform = s.t = t;
  }
  function boot(s, on) {
    if (on && !s.f.src) s.f.src = s.url;
    s.on = on;
    s.box.classList.toggle("on", on);
  }
  // Demo once each OS reports ready: open Viper Messenger, then Viper Browser (the pages animate the windows).
  addEventListener("message", (e) => {
    const s = e.source === mac.f.contentWindow ? mac : e.source === ios.f.contentWindow ? ios : null;
    if (!s || !e.data || e.data.type !== "os-ready" || s.demo) return;
    s.demo = true;
    const send = (app) => s.f.contentWindow.postMessage({ type: "open", app }, "*");
    setTimeout(() => send("messenger"), 900);
    setTimeout(() => send("browser"), 3600);
  });

  // Lid: open (110 degrees) from the first frame, never closes.
  const OPEN = -THREE.MathUtils.degToRad(110);
  let lid = 1, lidTo = 1, yaw = 0, pitch = 0, yawTo = 0, pitchTo = 0;
  boot(mac, true); setTimeout(() => boot(ios, true), 600); // the lid starts open and never closes
  // Focus: null | 'mac' | 'ios'. The camera flies to stand in front of that screen (poses computed in fit()).
  let focus = null;
  const fbtns = [...stage.parentElement.querySelectorAll(".d3-f")];
  function syncBar() { fbtns.forEach((b) => { b.hidden = b.dataset.f ? focus === b.dataset.f : !focus; b.setAttribute("aria-pressed", focus === b.dataset.f); }); }
  function setFocus(f) {
    focus = f;
    mac.box.style.pointerEvents = f === "mac" ? "auto" : "none"; ios.box.style.pointerEvents = f === "ios" ? "auto" : "none"; // far mode: taps reach the stage
    if (f) { yawTo = pitchTo = 0; stage.scrollIntoView({ block: "nearest" }); } // the whole stage below the sticky header (html scroll-padding-top), so the focused screen is not cut off
    syncBar(); fit();
  }
  fbtns.forEach((b) => b.addEventListener("click", () => setFocus(b.dataset.f || null)));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && focus) setFocus(null); });
  syncBar(); mac.box.style.pointerEvents = ios.box.style.pointerEvents = "none";

  // Drag (outside the screens) turns the pair a little; a click without a drag on the laptop toggles the lid.
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let x0 = null, y0 = 0, yaw0 = 0, pitch0 = 0, moved = false;
  stage.addEventListener("pointerdown", (e) => { x0 = e.clientX; y0 = e.clientY; yaw0 = yawTo; pitch0 = pitchTo; moved = false; });
  addEventListener("pointermove", (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
    if (focus) return;
    if (moved && e.pointerType !== "touch") { stage.classList.add("drag"); yawTo = THREE.MathUtils.clamp(yaw0 + dx * 0.004, -0.6, 0.6); pitchTo = THREE.MathUtils.clamp(pitch0 + dy * 0.003, -0.15, 0.3); }
    if (moved && e.pointerType === "touch") yawTo = THREE.MathUtils.clamp(yaw0 + dx * 0.005, -0.6, 0.6);
  });
  // The browser takes a vertical swipe for scrolling (touch-action: pan-y) and cancels the pointer: end the drag without a click, or the next touch anywhere turns the models.
  const cancel = () => { x0 = null; stage.classList.remove("drag"); };
  addEventListener("pointercancel", cancel); addEventListener("lostpointercapture", cancel);
  addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    x0 = null; stage.classList.remove("drag");
    if (moved) return;
    const r = stage.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hl = ray.intersectObject(laptop, true)[0], hp = ray.intersectObject(phone, true)[0];
    const hit = hp && (!hl || hp.distance < hl.distance) ? "ios" : hl ? "mac" : null;
    if (!focus) { if (hit) setFocus(hit); } else if (hit !== focus) setFocus(null);  // background or the other device goes back
  });

  // Narrow stages: the phone stands in front of the laptop's right corner instead of beside it.
  const phoneWide = phone.position.clone(), phoneNarrow = new THREE.Vector3(0.165, phone.position.y, 0.115);
  const pivot = new THREE.Group();
  scene.remove(world); pivot.add(world); scene.add(pivot);
  const cpos = new THREE.Vector3(), ctgt = new THREE.Vector3(), cup = new THREE.Vector3(0, 1, 0), gpos = new THREE.Vector3(), gtgt = new THREE.Vector3(), gup = new THREE.Vector3(0, 1, 0), ready = { v: false };
  const box = new THREE.Box3(), centre = new THREE.Vector3(), dir = new THREE.Vector3(0.1, 0.32, 1).normalize();
  // Fit: measure the pair with the lid open, turn around its centre, and move the camera back until every
  // corner of its box is inside the view (with a small margin).
  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h); vw = w; vh = h;
    camera.aspect = w / h;
    phone.position.copy(w / h < 1.5 ? phoneNarrow : phoneWide);
    const save = hinge.rotation.x, rot = pivot.rotation.clone();
    hinge.rotation.x = OPEN; pivot.rotation.set(0, 0, 0); pivot.position.set(0, 0, 0); world.position.set(0, 0, 0);
    scene.updateMatrixWorld(true);
    box.setFromObject(laptop).union(new THREE.Box3().setFromObject(phone)).getCenter(centre);  // not the shadow
    hinge.rotation.x = save; pivot.rotation.copy(rot);
    pivot.position.copy(centre); world.position.copy(centre).negate();
    camera.position.copy(dir); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), th = tv * camera.aspect;
    const inv = camera.matrixWorldInverse.clone().setPosition(0, 0, 0);
    let d = 0;
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(centre).applyMatrix4(inv);
      d = Math.max(d, v.z + Math.abs(v.x) / th, v.z + Math.abs(v.y) / tv);
    }
    gpos.copy(centre).addScaledVector(dir, d * 1.06); gtgt.copy(centre); gup.set(0, 1, 0);
    camera.updateProjectionMatrix();
    if (focus) { // stand on the screen's normal at the distance where it fills 92% of the stage
      const m = node(focus === "mac" ? "Screen" : "PhoneScreen"), rotS = pivot.rotation.clone();
      pivot.rotation.set(0, 0, 0); pivot.position.copy(centre); world.position.copy(centre).negate();
      if (focus === "mac") hinge.rotation.x = OPEN;
      scene.updateMatrixWorld(true);
      const bb = m.geometry.boundingBox, sc = m.getWorldScale(new THREE.Vector3());
      const c = bb.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld);
      const nrm = new THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(m.matrixWorld);
      const sw = (bb.max.x - bb.min.x) * sc.x, sh = (bb.max.y - bb.min.y) * sc.y;
      const dist = Math.max(sh / 2 / tv, sw / 2 / th) / 0.92 + (bb.max.z - bb.min.z) * sc.z * 0.5;
      gpos.copy(c).addScaledVector(nrm, dist); gtgt.copy(c); gup.copy(up);
      hinge.rotation.x = save; pivot.rotation.copy(rotS);
      scene.updateMatrixWorld(true);
    }
    if (!ready.v) { ready.v = true; cpos.copy(gpos); ctgt.copy(gtgt); cup.copy(gup); }
  }
  new ResizeObserver(fit).observe(stage);
  fit();

  let visible = true, running = false, last = 0;
  const kick = () => { if (visible && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; kick(); }).observe(stage);
  function frame(now) {
    if (!visible) { running = false; return; }
    const k = 1 - Math.exp(-(now - last) / 160); last = now;
    lid += (lidTo - lid) * Math.min(1, k * 0.55);
    yaw += (yawTo - yaw) * k; pitch += (pitchTo - pitch) * k;
    const e = lid < 0.5 ? 2 * lid * lid : 1 - Math.pow(-2 * lid + 2, 2) / 2;  // ease in-out
    hinge.rotation.x = OPEN * e;
    if (lidTo && lid > 0.9 && !mac.on) boot(mac, true);
    pivot.rotation.set(pitch, yaw, 0);
    const kc = Math.min(1, k * 1.1); // ~700 ms to settle
    cpos.lerp(gpos, kc); ctgt.lerp(gtgt, kc); cup.lerp(gup, kc).normalize();
    camera.position.copy(cpos); camera.up.copy(cup); camera.lookAt(ctgt);
    renderer.render(scene, camera);
    place(mac); place(ios);
    if (!stage.classList.contains("live")) stage.classList.add("live");
    requestAnimationFrame(frame);
  }
  kick();
}
