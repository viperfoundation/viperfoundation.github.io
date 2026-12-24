// Ecosystem orbit: the Viper eye in the middle and one drawing per product circling it on a ring that stands for TON,
// each tied to the eye by a light link. A Lottie (lotties/eco/eco-wide.json, eco-tall.json for phones) played by
// lottie_light (svg renderer). The Lottie is generated from the 3D scene (3d/ecosystem.glb) by vf-rebuild/tools/eco-lottie:
// every product's path and size are the scene's own, projected per frame, and each object is traced from its 3D render.
// Hover lights a product; a click or tap opens its card (a copy of its card from the list under the stage) next to it; hovering or focusing a card in the
// list lights up its product. Product names and texts come from those cards, so this file has no strings.
// Until the first frame the poster stands in: img/ecosystem/eco-*.webp is this Lottie's frame 0 (tools/poster.mjs).
// Reduced motion: the Lottie stays on frame 0 (the poster) and only the cards respond.
const stage = document.getElementById("eco");
if (stage) start().catch((err) => console.warn("Ecosystem:", err));

function script(src) {
  return new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s); });
}

// Linear keyframe value at frame f (the generator writes linear keyframes).
function at(prop, f) {
  if (!prop.a) return prop.k;
  const k = prop.k;
  let i = 0;
  while (i < k.length - 1 && k[i + 1].t <= f) i++;
  if (i === k.length - 1 || f <= k[0].t) return k[f <= k[0].t ? 0 : i].s;
  const u = (f - k[i].t) / (k[i + 1].t - k[i].t);
  return k[i].s.map((v, j) => v + (k[i + 1].s[j] - v) * u);
}

async function start() {
  const small = matchMedia("(max-width:820px)").matches, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const here = (p) => new URL(p, import.meta.url).href;
  const [data] = await Promise.all([
    fetch(here(`../lotties/eco/eco-${small ? "tall" : "wide"}.json`)).then((r) => r.json()),
    window.lottie || script(here("lottie-web-5.12.2/lottie_light.min.js")),
  ]);
  const W = data.w, H = data.h, OP = data.op, vf = data.vf;
  // tracks: read before lottie takes the data
  const tracks = {};
  for (const l of data.layers) if (/ front$/.test(l.nm)) tracks[l.nm.slice(0, -6)] = { p: l.ks.p, s: l.ks.s };

  const box = document.createElement("div");
  box.className = "eco-lot";
  box.setAttribute("aria-hidden", "true"); // the cards under the stage carry the same content
  stage.append(box);
  const anim = lottie.loadAnimation({ container: box, renderer: "svg", loop: true, autoplay: false, animationData: data,
    rendererSettings: { preserveAspectRatio: "xMidYMid meet", progressiveLoad: false } });
  await new Promise((ok) => anim.addEventListener("DOMLoaded", ok));
  anim.goToAndStop(0, true);

  const cards = [...document.querySelectorAll(".eco-card[data-node]")];
  const nodes = cards.filter((c) => tracks[c.dataset.node]).map((card) => {
    const name = card.dataset.node;
    return { card, name, k: 1, g: [...box.querySelectorAll("g.p-" + name)], line: box.querySelector("g.l-" + name) };
  });

  // comp units -> stage px: the svg spans the stage width and is centred vertically, like the poster
  let w = 0, h = 0, c = 1;
  const fit = () => { w = stage.clientWidth; h = stage.clientHeight; c = w / W; place(); };
  const toStage = (x, y) => [x * c, h / 2 + (y - H / 2) * c];
  const pos = (n, dy = 0) => { // product centre (dy metres above it), stage px
    const f = anim.currentFrame, p = at(tracks[n.name].p, f), s = at(tracks[n.name].s, f)[0] / 100;
    return toStage(p[0], p[1] - dy * s * vf.ppm[n.name] * n.k);
  };

  // Card next to the product: a copy of its card from the list (a real link).
  let tip = null, hot = null, pinned = false, xb = null;
  const head = document.querySelector("header"), copy = document.getElementById("hero-h")?.parentElement; // the headline's block lies over the stage's foot
  function show(n, withTip) {
    hot = n;
    cards.forEach((el) => el.classList.toggle("on", !!n && el === n.card));
    if (tip) { tip.remove(); tip = null; }
    if (xb) { xb.remove(); xb = null; }
    if (n && withTip) {
      tip = n.card.cloneNode(true);
      tip.classList.add("eco-tip"); tip.classList.remove("on", "big", "wide", "play");
      tip.removeAttribute("id"); tip.removeAttribute("style"); // a compact card: no bento sizing, no duplicate id
      tip.querySelectorAll(".peek").forEach((e) => e.remove());
      tip.tabIndex = -1; // the same link is in the list for keyboard users
      stage.append(tip);
      if (small) { // a phone: the card is a sheet over the stage with its own × (a sibling: no button inside the card's link)
        xb = document.createElement("button"); xb.type = "button"; xb.className = "eco-x"; xb.textContent = "×";
        xb.setAttribute("aria-label", stage.dataset.close || "Close");
        xb.addEventListener("click", () => { pinned = false; show(null); });
        stage.append(xb);
      }
    }
    stage.style.cursor = n ? "pointer" : "";
    // the lit product grows, its link brightens, the others dim; the orbit stops while a product is lit
    const f = anim.currentFrame;
    nodes.forEach((m) => {
      m.k = m === n ? 1.22 : 1;
      const p = at(tracks[m.name].p, f);
      m.g.forEach((g) => { g.style.transformOrigin = `${p[0]}px ${p[1]}px`; g.style.scale = m.k; });
      if (m.line) m.line.style.opacity = m === n ? 0.95 : n ? 0.15 : 0.35;
    });
    run();
    place();
  }
  function place() {
    if (!tip || !hot) return;
    if (small) { // a sheet over the stage only: full width, on the half without the product, clear of the header and the headline
      const [, cy] = pos(hot), sr = stage.getBoundingClientRect(); tip.style.left = "50%"; tip.classList.add("pin");
      const T = Math.max(0, (head ? head.getBoundingClientRect().bottom : 0) - sr.top) + 12, B = Math.min(h, copy ? copy.getBoundingClientRect().top - sr.top : h) - 12, th = tip.offsetHeight;
      if (B - T < th) { pinned = false; show(null); return; } // scrolled so far there is no room: close rather than cover the text
      const y = cy > h / 2 ? T : B - th;
      tip.style.top = y + "px"; tip.style.bottom = "auto"; xb.style.left = w - 12 - 44 + "px"; xb.style.top = y + "px"; return;
    }
    // beside, above or below the product: the spot inside the stage that covers neither the eye nor the product
    const tw = tip.offsetWidth, th = tip.offsetHeight, [cx, cy] = pos(hot), [, top] = pos(hot, 0.75), [, bot] = pos(hot, -0.55);
    const d = 0.7 * hot.k * (w / 1080) * 90, [ex, ey] = toStage(...vf.core), er = Math.min(w, h) * 0.14;
    const hb = Math.max(12, (head ? head.getBoundingClientRect().bottom : 0) - stage.getBoundingClientRect().top + 12); // the stage starts under the sticky header
    const fitIn = (l, t) => [Math.max(w * 0.12, Math.min(w - 12 - tw, l)), Math.max(hb, Math.min(h - 12 - th, t))]; // clear of the faded edge under the headline, below the header
    const over = (l, t, x0, y0, x1, y1) => Math.max(0, Math.min(l + tw, x1) - Math.max(l, x0)) * Math.max(0, Math.min(t + th, y1) - Math.max(t, y0));
    let best = null;
    for (const [l, t] of [[cx + d, cy - th / 2], [cx - d - tw, cy - th / 2], [cx - tw / 2, top - th - 8], [cx - tw / 2, bot + 8]]) {
      const [L, T] = fitIn(l, t), cost = over(L, T, ex - er, ey - er, ex + er, ey + er) * 2 + over(L, T, cx - d, top, cx + d, bot);
      if (!best || cost < best[2]) best = [L, T, cost];
    }
    tip.classList.remove("left", "right"); tip.style.translate = "0 0";
    tip.style.left = best[0] + "px"; tip.style.top = best[1] + "px";
  }

  // hit test by geometry, so a product under the headline's box still answers (as the 3D raycast did)
  const pick = (e) => { const els = document.elementsFromPoint(e.clientX, e.clientY); return nodes.find((n) => n.g.some((g) => els.some((el) => g.contains(el)))) || null; };
  // Drag sideways turns the ring (scrubs the loop: 3.44 frames per px = the 3D page's 0.006 rad per px).
  let x0 = null, y0 = 0, t0 = 0, f0 = 0, moved = false;
  // A press on a product counts even where the headline's box lies over the scene (the car on desktop): anything but a control.
  const sceneHit = (e) => stage.contains(e.target) || (!e.target.closest("a, button, input, textarea, select, summary, label, .eco-tips") && !!pick(e));
  addEventListener("pointerdown", (e) => { if (e.target.closest(".eco-tip, .eco-x") || !sceneHit(e)) return; x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); f0 = anim.currentFrame; moved = false; });
  addEventListener("pointermove", (e) => {
    if (x0 !== null) {
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 6) { moved = true; stage.classList.add("drag"); anim.goToAndStop((((f0 + dx * 3.44) % OP) + OP) % OP, true); place(); }
      return;
    }
    if (e.pointerType !== "mouse" || pinned || e.target.closest(".eco-tip")) return;
    const r = stage.getBoundingClientRect(), inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside && !tip) return; // a card in the list may be lighting its product
    const n = inside ? pick(e) : null;
    if (n !== hot) show(n, false); // hover only lights the product and stops the ring; the card opens on a click (as in the 3D scene)
  });
  addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    x0 = null; stage.classList.remove("drag");
    if (moved) { run(); return; }
    const touch = e.pointerType !== "mouse";
    if (touch && (performance.now() - t0 > 500 || Math.hypot(dx, dy) > 10)) { run(); return; } // a finger opens a card only by a short, still tap: not a scroll start, not a long press
    const n = pick(e);
    if (touch && n) { // the click that follows this tap lands on whatever is under the finger now: not on the card that just opened there
      const ac = new AbortController(); setTimeout(() => ac.abort(), 600);
      addEventListener("click", (c) => { if (c.target.closest?.(".eco-tip, .eco-x")) { c.preventDefault(); c.stopPropagation(); } ac.abort(); }, { capture: true, signal: ac.signal });
    }

    pinned = !!n; show(n, true);
  });
  addEventListener("pointercancel", () => { if (x0 === null) return; x0 = null; stage.classList.remove("drag"); run(); }); // the page took the touch (a scroll): no tap, no stale drag
  addEventListener("pointerdown", (e) => { // a tap off the stage closes the card (a mouse keeps the desktop behaviour)
    if (tip && e.pointerType !== "mouse" && !sceneHit(e)) { pinned = false; show(null); }
  });
  addEventListener("scroll", () => { if (tip && small) place(); }, { passive: true }); // the sheet stays clear of the header
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !pinned && !e.relatedTarget?.closest?.(".eco-tip")) show(null); }); // onto the card is not leaving
  nodes.forEach((n) => {
    const on = () => { pinned = false; show(n, false); }, off = () => { if (hot === n && !tip) show(null); };
    n.card.addEventListener("mouseenter", on); n.card.addEventListener("focus", on);
    n.card.addEventListener("mouseleave", off); n.card.addEventListener("blur", off);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && hot) { pinned = false; show(null); } });

  // Plays only on screen, with motion allowed, nothing lit and no drag.
  let seen = true;
  function run() { if (!still && seen && !hot && x0 === null && !document.hidden) anim.play(); else anim.pause(); }
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; run(); }).observe(stage);
  document.addEventListener("visibilitychange", run);
  new ResizeObserver(fit).observe(stage);
  fit();
  requestAnimationFrame(() => { stage.classList.add("live"); run(); });
}
