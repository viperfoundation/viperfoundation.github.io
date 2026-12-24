// Regular liquid glass on .glass elements. The refraction field of ybouane/liquidglass (MIT, src/shaders.ts "Glass"
// pass, default "Regular Glass" preset: refraction 0.69, chromatic aberration 0.05, edge highlight 0.05, fresnel 1,
// z-radius 40, biconvex pill bevel) is baked once per size into three displacement maps (R, G, B) that
// backdrop-filter: url() applies to what is behind (Chromium). The rim, inner stroke and fresnel are baked into a white
// overlay that every browser shows. No WebGL and no per-frame work. See NOTICE.
(() => {
  const P = { refraction: 0.69, chroma: 0.05, edgeHL: 0.05, fresnel: 1, zRadius: 40 };
  const t = document.createElement("div");
  t.style.cssText = "backdrop-filter: url(#t)";
  const urlOK = /url/.test(t.style.backdropFilter);
  const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const rr = (px, py, bx, by, r) => { const qx = Math.abs(px) - bx + r, qy = Math.abs(py) - by + r; return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r; };
  const bev = (d, z) => (d <= 0 ? 0 : d >= z ? z : Math.sqrt(d * (2 * z - d)));
  function bake(w, h, rad) {
    const hx = w / 2, hy = h / 2, r = Math.min(hx, hy, rad), z = P.zRadius, e = 2, maxD = Math.min(hx, hy), refrPow = 1 - 1 / 1.5;
    const off = [new Float32Array(w * h * 2), new Float32Array(w * h * 2), new Float32Array(w * h * 2)];
    const over = new Uint8ClampedArray(w * h * 4);
    let big = 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, px = x + 0.5 - hx, py = y + 0.5 - hy, sdf = rr(px, py, hx, hy, r);
      if (sdf > 0) continue;
      const inside = -sdf, edge = ss(maxD * 0.35, 0, inside);
      const hC = bev(inside, z);
      const gx = (bev(-rr(px + e, py, hx, hy, r), z) - bev(-rr(px - e, py, hx, hy, r), z)) / (2 * e);
      const gy = (bev(-rr(px, py + e, hx, hy, r), z) - bev(-rr(px, py - e, hx, hy, r), z)) / (2 * e);
      const nl = Math.hypot(gx, gy, 1), nx = -gx / nl, ny = -gy / nl, nz = 1 / nl;
      const depth = ss(0, z, inside), thickNorm = (hC * 2) / Math.max(z * 2, 1);
      const k = refrPow * (2 + thickNorm * 0.5) * P.refraction * 30, c = P.refraction * 4 * depth;
      const rx = gx * k - (px / hx) * c, ry = gy * k - (py / hy) * c; // shader: (exit+entry+through)*refract*30 + centreDir*refract*4*depth
      const ca = P.chroma * 18 * (edge * 0.7 + 0.3) * 2;
      const o = [[rx + nx * ca, ry + ny * ca], [rx, ry], [rx - nx * ca, ry - ny * ca]];
      for (let c3 = 0; c3 < 3; c3++) { off[c3][i * 2] = o[c3][0]; off[c3][i * 2 + 1] = o[c3][1]; big = Math.max(big, Math.abs(o[c3][0]), Math.abs(o[c3][1])); }
      const fres = Math.pow(1 - Math.abs(nz), 4) * P.fresnel;
      const stroke = ss(-2.5, -1.5, sdf) * (1 - ss(-1, 0, sdf)) * (0.4 + 0.6 * (0.5 + 0.5 * (-py / hy)));
      const a = edge * P.edgeHL * 0.22 + ss(5, 0, inside) * P.edgeHL * 0.15 + stroke * P.edgeHL * 0.55 + (-ny * 0.5 + 0.5) * fres * 0.08 + fres * 0.2;
      over.set([255, 255, 255, 255 * Math.min(1, a) * (1 - ss(-1.5, 0.5, sdf))], i * 4);
    }
    const S = Math.ceil(big * 2 + 2), cv = document.createElement("canvas"), g = cv.getContext("2d");
    cv.width = w; cv.height = h;
    const png = (data) => { g.putImageData(new ImageData(data, w, h), 0, 0); return cv.toDataURL("image/png"); };
    const maps = off.map((f) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d.set([128 + (f[i * 2] / S) * 255, 128 + (f[i * 2 + 1] / S) * 255, 128, 255], i * 4); return png(d); });
    return { S, maps, over: png(over) };
  }
  function filterURL(w, h, { S, maps }) {
    const keep = ["1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0", "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0", "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0"];
    const pass = maps.map((m, c) => `<feImage x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" href="${m}" result="m${c}"/><feDisplacementMap in="SourceGraphic" in2="m${c}" scale="${S}" xChannelSelector="R" yChannelSelector="G"/><feColorMatrix type="matrix" values="${keep[c]}" result="c${c}"/>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><filter id="g" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">${pass}<feBlend in="c0" in2="c1" mode="screen"/><feBlend in2="c2" mode="screen"/></filter></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}#g")`;
  }
  function draw(el) {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (!w || !h || el._glass === w + "x" + h) return;
    el._glass = w + "x" + h;
    const b = bake(w, h, el.dataset.radius ? +el.dataset.radius : Infinity); // data-radius: corner radius in px (default: pill)
    el.style.backgroundImage = `url(${b.over})`;
    el.style.backgroundSize = "100% 100%";
    if (urlOK) el.style.backdropFilter = filterURL(w, h, b);
  }
  document.querySelectorAll(".glass").forEach((el) => { draw(el); new ResizeObserver(() => draw(el)).observe(el); });
})();
