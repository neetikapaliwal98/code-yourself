// "I coded myself into Christmas lights"
// A curtain of fairy lights drops down in a cosy dark room, switches on with a
// click, plays a few colour chases, then a warm wave sweeps out from the face
// and only the bulbs that draw your portrait stay lit. Your name blinks below.

import { analyzePortrait } from "../lineart.js";

export const LIGHTS_GRID = { cellAspect: 1, sharpen: 0 };
export const LIGHTS_DURATION = 12;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = (a, b, v) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Classic multicolour fairy lights + warm white
const COLORS = ["#ff4040", "#3dff7f", "#4aa8ff", "#ffc94a", "#ff6ad5"];
const WARM = "#ffd8a8";

// Pre-render one glowing bulb per colour; drawing images is much faster than gradients.
function bulbSprite(color) {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.1, color);
  grad.addColorStop(0.28, color + "66");
  grad.addColorStop(1, color + "00");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function createLights(grid, { width, height, name = "", source, seed = 5 }) {
  const rand = rng(seed);
  const sprites = COLORS.map(bulbSprite);
  const warm = bulbSprite(WARM);

  // ---------- Curtain layout ----------
  const sp = 12; // distance between bulbs (and between strands)
  const rodY = 70;
  const left = 36;
  const cols = Math.floor((width - left * 2) / sp) + 1;
  const bottom = height * 0.86;
  const rows = Math.floor((bottom - rodY - 18) / sp);

  // ---------- What each bulb should show ----------
  const box = { x: 50, y: rodY + 24, w: width - 100, h: height * 0.62 };
  const A = analyzePortrait(source, box);
  const toneAt = (x, y) => {
    const ax = Math.round((x - box.x) * A.S), ay = Math.round((y - box.y) * A.S);
    if (ax < 2 || ay < 2 || ax >= A.W - 2 || ay >= A.H - 2) return 0;
    // average a small patch so each bulb represents its whole area
    let sum = 0, cnt = 0, line = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const i = (ay + dy) * A.W + ax + dx;
        if (!A.mask[i]) continue;
        sum += A.local[i]; cnt++;
        if (A.edge[i] && (A.T[i] < 0.38 || A.silhouette(i))) line = 1;
      }
    }
    if (!cnt) return 0;
    const t = smooth(0.4, 0.78, sum / 25); // partly-covered bulbs on the outline get dimmer
    const v = Math.max(t, line * 0.75);
    // fade out towards the bottom (head + shoulders)
    const fy = (y - box.y) / box.h;
    return fy > 0.62 ? v * clamp01(1 - (fy - 0.62) / 0.3) : v;
  };

  // Name, spelled with bulbs
  const nameCanvas = document.createElement("canvas");
  nameCanvas.width = width;
  nameCanvas.height = height;
  const nctx = nameCanvas.getContext("2d", { willReadFrequently: true });
  const nameY = box.y + box.h + (bottom - box.y - box.h) / 2;
  if (name) {
    let size = 230;
    nctx.font = `900 ${size}px Arial Black, Arial, sans-serif`;
    while (nctx.measureText(name.toUpperCase()).width > width * 0.8 && size > 40) {
      size -= 8;
      nctx.font = `900 ${size}px Arial Black, Arial, sans-serif`;
    }
    nctx.textAlign = "center";
    nctx.textBaseline = "middle";
    nctx.fillStyle = "#fff";
    nctx.fillText(name.toUpperCase(), width / 2, nameY);
  }
  const nameData = nctx.getImageData(0, 0, width, height).data;
  const inName = (x, y) => nameData[(Math.round(y) * width + Math.round(x)) * 4 + 3] > 128;

  const faceX = width / 2, faceY = box.y + box.h * 0.3;
  const bulbs = [];
  for (let c = 0; c < cols; c++) {
    const x = left + c * sp;
    for (let r = 0; r < rows; r++) {
      const y = rodY + 18 + r * sp;
      bulbs.push({
        c, r, x, y,
        face: toneAt(x, y),
        name: name ? inName(x, y) : false,
        color: (c + r * 2) % COLORS.length,
        on: 1.8 + rand() * 0.6, // power-on flicker time
        wave: 5 + Math.hypot(x - faceX, y - faceY) / 950, // warm wave reaches this bulb
        tw: rand() * Math.PI * 2,
      });
    }
  }
  const strandDelay = Array.from({ length: cols }, (_, c) => c * 0.006 + rand() * 0.25);

  // ---------- Room ----------
  const bokeh = Array.from({ length: 26 }, () => ({
    x: rand() * width, y: rand() * height, r: 30 + rand() * 90,
    col: ["255,170,90", "255,90,90", "120,200,255"][Math.floor(rand() * 3)], p: rand() * 6,
  }));

  const bloom = document.createElement("canvas");
  bloom.width = width / 4;
  bloom.height = height / 4;
  const bctx = bloom.getContext("2d");

  return function draw(ctx, t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;

    // Cosy dark wall, gets a little warmer once the lights are on
    const lit = smooth(1.8, 3, t);
    const wall = ctx.createRadialGradient(width / 2, height * 0.4, 100, width / 2, height * 0.45, height * 0.8);
    wall.addColorStop(0, `rgb(${22 + 18 * lit},${14 + 8 * lit},${16 + 6 * lit})`);
    wall.addColorStop(1, "#050304");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, width, height);

    // Out-of-focus fairy lights far behind (depth)
    ctx.globalCompositeOperation = "lighter";
    for (const b of bokeh) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      const a = 0.05 * lit * (0.7 + 0.3 * Math.sin(t + b.p));
      g.addColorStop(0, `rgba(${b.col},${a})`);
      g.addColorStop(1, `rgba(${b.col},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    ctx.globalCompositeOperation = "source-over";

    // Curtain rod
    ctx.fillStyle = "#3a2a1c";
    ctx.fillRect(20, rodY - 6, width - 40, 8);

    // Strands drop down from the rod
    const fullLen = rows * sp + 18;
    const drop = strandDelay.map((d) => {
      const p = clamp01((t - d) / 1.1);
      // little bounce at the end, like a real curtain falling
      return fullLen * (ease(Math.min(1, p * 1.05)) + Math.sin(clamp01(p) * Math.PI) * 0.02);
    });
    ctx.strokeStyle = "rgba(60,48,38,0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let c = 0; c < cols; c++) {
      const x = left + c * sp;
      ctx.moveTo(x, rodY);
      ctx.lineTo(x + Math.sin(t * 0.9 + c * 0.25) * 1.5, rodY + drop[c]);
    }
    ctx.stroke();

    // Bulbs
    ctx.globalCompositeOperation = "lighter";
    for (const b of bulbs) {
      if (b.y - rodY > drop[b.c]) continue; // not dropped yet
      const sway = Math.sin(t * 0.9 + b.c * 0.25) * 1.5 * ((b.y - rodY) / fullLen);
      const x = b.x + sway;

      // Phase 1: switch on with a flicker
      const flick = t < b.on ? 0 : t < b.on + 0.25 ? (Math.sin(t * 60 + b.tw) > 0 ? 1 : 0.2) : 1;
      // Phase 2: colour chase (diagonal rainbow stripes running down)
      const chase = 0.35 + 0.65 * (Math.sin(b.r * 0.32 - t * 7 + b.c * 0.18) > 0.2 ? 1 : 0);
      const color = (b.color + Math.floor(t * 2.5)) % COLORS.length;
      let multi = flick * chase;
      let white = 0;

      // Phase 3: warm wave from the face; only portrait bulbs stay lit
      const w = smooth(b.wave, b.wave + 0.5, t);
      if (w > 0) {
        if (b.name) {
          // name keeps playing colours, twinkling
          multi = (1 - w) * multi + w * (0.75 + 0.25 * Math.sin(t * 5 + b.tw));
        } else {
          const tw = 0.9 + 0.1 * Math.sin(t * 2.5 + b.tw);
          multi *= 1 - w;
          white = w * Math.pow(b.face, 1.3) * tw;
          // a bright flash as the wave passes by
          white += Math.sin(w * Math.PI) * 0.5 * (b.face > 0.05 ? 1 : 0.3);
        }
      }

      if (multi > 0.01) {
        ctx.globalAlpha = Math.min(0.85, multi);
        const s = 9 + 7 * multi;
        ctx.drawImage(sprites[color], x - s / 2, b.y - s / 2, s, s);
      }
      if (white > 0.01) {
        // Small, distinct bulbs: you should still see each light, not a solid blob
        ctx.globalAlpha = Math.min(0.9, 0.25 + 0.75 * white);
        const s = 6 + 12 * Math.min(1, white);
        ctx.drawImage(warm, x - s / 2, b.y - s / 2, s, s);
      }
      if (multi + white < 0.12) {
        // unlit glass bulb
        ctx.globalAlpha = 0.1;
        ctx.fillStyle = "#8a7a6a";
        ctx.fillRect(x - 1, b.y - 1.5, 2, 3);
      }
    }
    ctx.globalAlpha = 1;

    // Glow
    bctx.clearRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(4px)";
    bctx.drawImage(ctx.canvas, 0, 0, bloom.width, bloom.height);
    bctx.filter = "none";
    ctx.globalAlpha = 0.75;
    ctx.drawImage(bloom, 0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  };
}
