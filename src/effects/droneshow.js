// Drone show over a mountain lake under the aurora:
//   1. drone lights wake up one by one on the water
//   2. they rise in a twisting double helix
//   3. the helix folds into a  </>  code symbol
//   4. it ripples out into your portrait (line-art style), your name types in below
//   5. everything reflects in the lake, with shooting stars at the end

import { PALETTES, paletteColor } from "../sampler.js";
import { portraitPoints } from "../lineart.js";

export const SHOW_GRID = { cellAspect: 1, sharpen: 0.6 };
export const SHOW_DURATION = 13;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Draw text on a hidden canvas and return the filled pixels as points.
function textPoints(text, cx, cy, maxWidth, step, font = "900 {s}px Arial Black, Arial, sans-serif") {
  const c = document.createElement("canvas");
  c.width = Math.ceil(maxWidth);
  c.height = 300;
  const g = c.getContext("2d");
  let size = 220;
  const set = () => (g.font = font.replace("{s}", size));
  set();
  while (g.measureText(text).width > maxWidth * 0.95 && size > 30) { size -= 6; set(); }
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, c.width / 2, 150);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const pts = [];
  for (let y = 0; y < c.height; y += step) {
    for (let x = 0; x < c.width; x += step) {
      if (data[(y * c.width + x) * 4 + 3] > 128) pts.push([cx - c.width / 2 + x, cy - 150 + y]);
    }
  }
  return pts;
}

export function createDroneShow(grid, { width, height, palette = "photo", name = "", source, seed = 21 }) {
  const rand = rng(seed);
  const pal = PALETTES[palette];
  // Works in both shapes: 16:9 (full screen on a laptop) and 9:16 (phone)
  const land = width > height;
  const horizon = height * (land ? 0.87 : 0.83);

  // ---------- Targets ----------
  const srcAspect = (source.naturalWidth || source.width) / (source.naturalHeight || source.height);
  let box;
  if (land) {
    // Portrait on the left, your name on the right
    const h = height * 0.8;
    const w = Math.min(width * 0.5, h * srcAspect);
    box = { x: width * 0.32 - w / 2, y: height * 0.04, w, h };
  } else {
    box = { x: width * 0.07, y: height * 0.035, w: width * 0.86, h: height * 0.6 };
  }
  const portrait = portraitPoints(source, box, { spacing: land ? 7 : 8, fillSpacing: land ? 6.5 : 7.5 });
  const faceCx = box.x + box.w / 2;
  const faceCy = box.y + box.h * 0.3;

  const nameTxt = (name || "").toUpperCase();
  const namePts = nameTxt
    ? land
      ? textPoints(nameTxt, width * 0.78, height * 0.42, width * 0.34, 8)
      : textPoints(nameTxt, width / 2, height * 0.705, width * 0.6, 9)
    : [];
  const nameMinX = namePts.reduce((m, p) => Math.min(m, p[0]), Infinity);
  const nameMaxX = namePts.reduce((m, p) => Math.max(m, p[0]), -Infinity);

  const codePts = textPoints("</>", width / 2, height * (land ? 0.42 : 0.36), land ? width * 0.45 : width * 0.8, 7, "700 {s}px Menlo, Consolas, monospace");

  const ledColor = (tone, kind) => {
    if (pal) return paletteColor(pal, tone);
    // Rose-gold LEDs: lines bright and warm, shading softer and pinker
    return kind === "line" ? [255, 236, 228] : [255, 196 + 30 * tone, 214 + 20 * tone];
  };

  const drones = [];
  for (const p of portrait) {
    // LED white with a soft hint of your real colours (lips, bindi, earrings)
    const led = ledColor(p.tone, p.kind);
    const col = palette === "photo-color" ? [p.r, p.g, p.b] : pal ? led : led.map((v, k) => v * 0.72 + [p.r, p.g, p.b][k] * 0.28 + 20);
    const dist = Math.hypot(p.x - faceCx, p.y - faceCy) / height;
    drones.push({
      tx: p.x, ty: p.y,
      // Shading drones: brighter skin = bigger, brighter LED. The size contrast
      // is what draws eyes, brows and the smile.
      size: p.kind === "line" ? 1.4 + 0.5 * p.tone : 0.8 + Math.pow(p.tone, 1.6) * 1.9,
      alpha: p.kind === "line" ? 0.95 * p.tone : 0.2 + 0.8 * Math.pow(p.tone, 1.4),
      color: col,
      // Ripple: drones near the face land first, the rest spread outwards
      arrive: 6.3 + dist * 3.2 + rand() * 0.35,
    });
  }
  for (const [x, y] of namePts) {
    drones.push({
      tx: x, ty: y, size: 2.6, alpha: 1, color: [255, 226, 236],
      // Typed in letter by letter, left to right
      arrive: 8.4 + ((x - nameMinX) / Math.max(1, nameMaxX - nameMinX)) * 1.6,
    });
  }

  const N = drones.length;
  drones.forEach((d, i) => {
    d.wake = rand() * 1.1; // light switches on
    d.wx = width * 0.08 + rand() * width * 0.84; // spot on the water
    d.rise = 1.0 + rand() * 1.2; // when it lifts off
    d.u = rand(); // position along the helix
    d.strand = i % 2;
    const cp = codePts[Math.floor(rand() * codePts.length)];
    d.cx = cp[0] + (rand() - 0.5) * 5;
    d.cy = cp[1] + (rand() - 0.5) * 5;
    d.toCode = 3.6 + rand() * 0.8;
    d.tw = rand() * Math.PI * 2;
    d.fill = `rgb(${d.color[0] | 0},${d.color[1] | 0},${d.color[2] | 0})`;
  });

  // ---------- Scenery ----------
  const stars = Array.from({ length: 220 }, () => [rand() * width, rand() * horizon * 0.85, rand() * 1.5 + 0.4, rand() * 6]);
  const ridge = (base, amp, rough, s) => {
    const r = rng(s);
    const pts = [];
    let y = 0;
    for (let x = 0; x <= width + 40; x += 40) {
      y = y * 0.6 + (r() - 0.5) * rough;
      pts.push([x, base - amp * (0.5 + 0.5 * Math.sin(x / 210 + s)) + y]);
    }
    return pts;
  };
  const mountains = [
    { pts: ridge(horizon - 10, land ? 110 : 150, 60, 3), color: "#0c0f22" },
    { pts: ridge(horizon + 2, land ? 55 : 80, 40, 9), color: "#06070f" },
  ];
  const shooting = [
    { t: 10.4, x: width * 0.85, y: height * 0.08 },
    { t: 11.5, x: width * 0.35, y: height * 0.04 },
    { t: 12.2, x: width * 0.95, y: height * 0.18 },
  ];

  const bloom = document.createElement("canvas");
  bloom.width = width / 4;
  bloom.height = height / 4;
  const bctx = bloom.getContext("2d");

  function helixPos(d, t) {
    const top = height * (land ? 0.06 : 0.12), bottom = horizon - 60;
    const y = bottom - d.u * (bottom - top);
    const a = d.u * Math.PI * 6 + t * 2.2 + d.strand * Math.PI;
    const r = Math.min(width, height) * (land ? 0.32 : 0.2) * (0.55 + 0.45 * d.u);
    return [width / 2 + Math.sin(a) * r, y, Math.cos(a)];
  }

  function position(d, t) {
    // 1) floating on the water
    let x = d.wx, y = horizon + 4, depth = 0;
    // 2) rising into the helix
    const rp = clamp01((t - d.rise) / 1.6);
    if (rp > 0) {
      const [hx, hy, hz] = helixPos(d, t);
      const e = ease(rp);
      x += (hx - x) * e; y += (hy - y) * e; depth = hz * e;
    }
    // 3) folding into </>
    const cp = ease(clamp01((t - d.toCode) / 1.4));
    if (cp > 0) { x += (d.cx - x) * cp; y += (d.cy - y) * cp; depth *= 1 - cp; }
    // 4) rippling out into the portrait / name
    const pp = ease(clamp01((t - d.arrive) / 1.5));
    if (pp > 0) {
      // small outward swirl on the way
      const sw = Math.sin(pp * Math.PI) * 40;
      x += (d.tx - x) * pp + sw * Math.cos(d.tw);
      y += (d.ty - y) * pp + sw * Math.sin(d.tw);
    }
    return [x, y, depth, pp];
  }

  // Aurora: soft vertical light curtains that slowly sway
  function drawAurora(ctx, t) {
    ctx.globalCompositeOperation = "lighter";
    const bands = [
      { y: 0.22, c: "60,255,180", a: 0.075, ph: 0 },
      { y: 0.3, c: "110,120,255", a: 0.05, ph: 2 },
      { y: 0.17, c: "255,110,210", a: 0.04, ph: 4 },
    ];
    for (const b of bands) {
      for (let x = 0; x < width; x += 4) {
        const base = height * b.y + Math.sin(x / 190 + t * 0.35 + b.ph) * 70 + Math.sin(x / 61 + t * 0.6) * 14;
        // rays: brightness varies quickly across x, like real aurora curtains
        const ray = 0.45 + 0.55 * Math.pow(Math.abs(Math.sin(x / 23 + b.ph + t * 0.25) * Math.sin(x / 9.7 + b.ph)), 0.6);
        const h = 170 + 90 * Math.sin(x / 120 + t * 0.5 + b.ph);
        const g = ctx.createLinearGradient(0, base - h, 0, base + 10);
        g.addColorStop(0, `rgba(${b.c},0)`);
        g.addColorStop(0.85, `rgba(${b.c},${b.a * ray})`);
        g.addColorStop(1, `rgba(${b.c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, base - h, 4, h + 10);
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  return function draw(ctx, t) {
    // Sky
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#01020a");
    sky.addColorStop(0.6, "#05091c");
    sky.addColorStop(1, "#0e1430");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizon);
    for (const [x, y, r, p] of stars) {
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.6 + p);
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, r, r);
    }
    ctx.globalAlpha = 1;
    // The aurora dims while the portrait is up, so your face stays the hero
    ctx.save();
    ctx.globalAlpha = 1 - 0.65 * ease(clamp01((t - 6) / 2.5));
    drawAurora(ctx, t);
    ctx.restore();

    for (const m of mountains) {
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      for (const [x, y] of m.pts) ctx.lineTo(x, y);
      ctx.lineTo(width, horizon);
      ctx.fill();
    }

    // Drones
    ctx.globalCompositeOperation = "lighter";
    for (const d of drones) {
      const on = clamp01((t - d.wake) / 0.4);
      if (on === 0) continue;
      const [x, y, depth, pp] = position(d, t);
      const tw = pp === 1 ? 0.88 + 0.12 * Math.sin(t * 3 + d.tw) : 1;
      // On the way, every drone is a bright LED; once landed it takes its portrait shade
      const alpha = pp < 1 ? 0.9 * (1 - 0.1 * pp) + d.alpha * 0.1 * pp : d.alpha;
      ctx.globalAlpha = on * alpha * tw * (1 - Math.max(0, -depth) * 0.5);
      ctx.fillStyle = d.fill;
      ctx.beginPath();
      ctx.arc(x, y, (pp < 1 ? 2.3 : d.size) * (1 + depth * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }

    // Shooting stars
    for (const s of shooting) {
      const age = t - s.t;
      if (age < 0 || age > 0.9) continue;
      const x = s.x - age * 900, y = s.y + age * 420;
      const g = ctx.createLinearGradient(x, y, x + 180, y - 84);
      g.addColorStop(0, `rgba(255,255,255,${1 - age})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = g;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 180, y - 84);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Glow
    bctx.clearRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(3px)";
    bctx.drawImage(ctx.canvas, 0, 0, width, horizon, 0, 0, bloom.width, (bloom.height * horizon) / height);
    bctx.filter = "none";
    ctx.globalAlpha = 0.6;
    ctx.drawImage(bloom, 0, 0, bloom.width, (bloom.height * horizon) / height, 0, 0, width, horizon);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    // Lake: mirrored, rippling reflection of everything above the horizon
    const waterH = height - horizon;
    ctx.fillStyle = "#02030a";
    ctx.fillRect(0, horizon, width, waterH);
    for (let y = 0; y < waterH; y += 3) {
      const srcY = horizon - y * 1.6 - 3;
      if (srcY < 0) break;
      const wave = Math.sin(y * 0.18 - t * 3) * (2 + y * 0.04);
      ctx.globalAlpha = 0.42 * (1 - y / waterH);
      ctx.drawImage(ctx.canvas, 0, srcY, width, 4.8, wave, horizon + y, width, 3);
    }
    ctx.globalAlpha = 1;
  };
}
