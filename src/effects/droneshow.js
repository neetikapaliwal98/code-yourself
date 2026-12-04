// Full "drone show" sequence over a night city:
//   1. drones launch from the ground in a stream
//   2. they form a glowing 3D sphere that spins
//   3. the sphere morphs into your portrait (lit dots + outlines) and your name
//   4. fireworks go off while the portrait twinkles

import { PALETTES, paletteColor } from "../sampler.js";

export const SHOW_GRID = { cellAspect: 1, sharpen: 1.2 };
export const SHOW_DURATION = 12;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Edge strength (Sobel) on the brightness grid. Background counts as black,
// so the outline of your hair and shoulders shows up as an edge too.
function edges(grid) {
  const { cols, rows, cells } = grid;
  const B = (x, y) => {
    // Clamp at the photo border so the frame edge isn't drawn as an outline
    x = Math.min(cols - 1, Math.max(0, x));
    y = Math.min(rows - 1, Math.max(0, y));
    const c = cells[y * cols + x];
    return c.isBackground ? 0 : c.brightness;
  };
  const out = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const gx = B(x + 1, y - 1) + 2 * B(x + 1, y) + B(x + 1, y + 1) - B(x - 1, y - 1) - 2 * B(x - 1, y) - B(x - 1, y + 1);
      const gy = B(x - 1, y + 1) + 2 * B(x, y + 1) + B(x + 1, y + 1) - B(x - 1, y - 1) - 2 * B(x, y - 1) - B(x + 1, y - 1);
      out[y * cols + x] = Math.hypot(gx, gy) / 4;
    }
  }
  return out;
}

// Turn text into points by drawing it and sampling the filled pixels.
function textPoints(text, cx, cy, maxWidth, step) {
  const c = document.createElement("canvas");
  c.width = maxWidth;
  c.height = 220;
  const g = c.getContext("2d");
  let size = 170;
  g.font = `900 ${size}px Arial Black, Arial, sans-serif`;
  while (g.measureText(text).width > maxWidth * 0.95 && size > 40) {
    size -= 6;
    g.font = `900 ${size}px Arial Black, Arial, sans-serif`;
  }
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, maxWidth / 2, 110);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const pts = [];
  for (let y = 0; y < c.height; y += step) {
    for (let x = 0; x < c.width; x += step) {
      if (data[(y * c.width + x) * 4 + 3] > 128) pts.push([cx - maxWidth / 2 + x, cy - 110 + y, 0.9]);
    }
  }
  return pts;
}

export function createDroneShow(grid, { width, height, palette = "photo", name = "", seed = 11 }) {
  const rand = rng(seed);
  const pal = PALETTES[palette];
  const edge = edges(grid);

  // --- Target points: portrait ---
  // Lit areas use every other cell (a neat drone grid), edges use every cell.
  // Use head and shoulders only (top 72% of the photo), scaled to leave
  // room for your name and the city skyline below.
  const keepRows = Math.floor(grid.rows * 0.72);
  const scale = (height * 0.64) / (keepRows * grid.cellH);
  const offX = (width - grid.cols * grid.cell * scale) / 2;
  const offY = height * 0.05;
  const targets = [];
  for (const c of grid.cells) {
    if (c.isBackground || c.y >= keepRows) continue;
    // Fade the shoulders out instead of a hard cut at the bottom
    const fadeStart = keepRows * 0.85;
    if (c.y > fadeStart && rand() < (c.y - fadeStart) / (keepRows - fadeStart)) continue;
    const e = edge[c.y * grid.cols + c.x];
    const lit = c.brightness > 0.55 && (c.x + c.y) % 2 === 0;
    const line = e > 0.22;
    if (!lit && !line) continue;
    targets.push([
      offX + (c.x + 0.5) * grid.cell * scale,
      offY + (c.y + 0.5) * grid.cellH * scale,
      Math.max(c.brightness, line ? 0.7 : 0),
      c,
    ]);
  }
  // --- Target points: name, written in drones under the portrait ---
  if (name) {
    for (const p of textPoints(name.toUpperCase(), width / 2, height * 0.755, width * 0.62, 8)) targets.push(p);
  }

  // --- Sphere formation (Fibonacci sphere: evenly spread points) ---
  const N = targets.length;
  const R = width * 0.28;
  const sphere = targets.map((_, i) => {
    const y = 1 - (2 * (i + 0.5)) / N;
    const r = Math.sqrt(1 - y * y);
    const th = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(th) * r, y, Math.sin(th) * r];
  });
  // Shuffle which sphere spot each drone takes, so the morph swirls nicely
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [sphere[i], sphere[j]] = [sphere[j], sphere[i]];
  }
  const center = [width / 2, height * 0.38];

  const drones = targets.map(([tx, ty, b, c], i) => {
    const color = pal
      ? paletteColor(pal, b)
      : c && palette === "photo-color"
        ? [c.r, c.g, c.b]
        : [255, 205 + 30 * b, 215 + 25 * b]; // warm pink-white LED, like real shows
    return {
      tx, ty,
      s: sphere[i],
      gx: width * 0.2 + rand() * width * 0.6, // launch pad position
      launch: (i / N) * 1.6 + rand() * 0.3, // stream: drones take off one after another
      morph: 4.6 + rand() * 0.9 + (ty / height) * 0.6,
      alpha: 0.45 + 0.55 * b,
      fill: `rgb(${color[0] | 0},${color[1] | 0},${color[2] | 0})`,
      tw: rand() * Math.PI * 2,
    };
  });

  // --- City skyline ---
  const buildings = [];
  for (let x = -20; x < width + 20; ) {
    const w = 50 + rand() * 90;
    const h = height * (0.04 + rand() * 0.1);
    const windows = [];
    for (let wy = 14; wy < h - 10; wy += 22) {
      for (let wx = 10; wx < w - 10; wx += 18) if (rand() < 0.28) windows.push([wx, wy, rand()]);
    }
    buildings.push({ x, w, h, windows });
    x += w + 4;
  }
  const stars = Array.from({ length: 180 }, () => [rand() * width, rand() * height * 0.7, rand() * 1.4 + 0.4, rand() * 6]);

  // --- Fireworks ---
  const fireworks = [
    { t: 7.4, x: width * 0.15, y: height * 0.2, hue: 140 },
    { t: 8.2, x: width * 0.85, y: height * 0.16, hue: 320 },
    { t: 9.4, x: width * 0.2, y: height * 0.12, hue: 45 },
    { t: 10.2, x: width * 0.82, y: height * 0.24, hue: 190 },
  ].map((f) => ({ ...f, sparks: Array.from({ length: 150 }, () => [rand() * Math.PI * 2, 140 + rand() * 200]) }));

  const bloom = document.createElement("canvas");
  bloom.width = width / 4;
  bloom.height = height / 4;
  const bctx = bloom.getContext("2d");

  function spherePoint(s, t) {
    const a = t * 0.9; // spin around the vertical axis
    const tilt = 0.35;
    let [x, y, z] = s;
    [x, z] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
    [y, z] = [y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)];
    const persp = 1 / (1 + z * 0.35); // simple perspective: far side smaller
    return [center[0] + x * R * persp, center[1] + y * R * persp, z];
  }

  return function draw(ctx, t) {
    // Sky
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#020208");
    sky.addColorStop(0.75, "#070616");
    sky.addColorStop(1, "#1a0b26");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    for (const [x, y, r, p] of stars) {
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.7 + p);
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, r, r);
    }
    ctx.globalAlpha = 1;

    // Drones
    ctx.globalCompositeOperation = "lighter";
    const ground = height * 0.93;
    for (const d of drones) {
      const sp = spherePoint(d.s, t);
      let x, y, depth = 0;
      const lp = clamp01((t - d.launch) / 1.8);
      if (lp < 1) {
        // Rising from the ground towards its sphere spot
        const e = easeInOut(lp);
        x = d.gx + (sp[0] - d.gx) * e;
        y = ground + (sp[1] - ground) * e;
        if (lp === 0) continue;
      } else {
        const m = easeInOut(clamp01((t - d.morph) / 2.2));
        x = sp[0] + (d.tx - sp[0]) * m;
        y = sp[1] + (d.ty - sp[1]) * m;
        depth = sp[2] * (1 - m);
      }
      const settled = t > d.morph + 2.2;
      const tw = settled ? 0.85 + 0.15 * Math.sin(t * 3 + d.tw) : 1;
      ctx.globalAlpha = d.alpha * tw * (1 - depth * 0.45);
      ctx.fillStyle = d.fill;
      ctx.beginPath();
      ctx.arc(x, y, 2.6 * (1 - depth * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }

    // Fireworks
    for (const f of fireworks) {
      const age = t - f.t;
      if (age < 0 || age > 2.2) continue;
      const fade = 1 - age / 2.2;
      for (const [ang, spd] of f.sparks) {
        const r = spd * (1 - Math.exp(-age * 2.2));
        const x = f.x + Math.cos(ang) * r;
        const y = f.y + Math.sin(ang) * r + 40 * age * age;
        ctx.globalAlpha = fade;
        ctx.fillStyle = `hsl(${f.hue},100%,${60 + 25 * fade}%)`;
        ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
        // short trail behind each spark
        const r2 = spd * (1 - Math.exp(-Math.max(0, age - 0.12) * 2.2));
        ctx.globalAlpha = fade * 0.5;
        ctx.fillRect(f.x + Math.cos(ang) * r2 - 1.5, f.y + Math.sin(ang) * r2 + 40 * age * age - 1.5, 3, 3);
      }
    }
    ctx.globalAlpha = 1;

    // Glow
    bctx.clearRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(3px)";
    bctx.drawImage(ctx.canvas, 0, 0, bloom.width, bloom.height);
    bctx.filter = "none";
    ctx.globalAlpha = 0.9;
    ctx.drawImage(bloom, 0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    // City skyline in front
    for (const b of buildings) {
      const top = height - b.h;
      ctx.fillStyle = "#07050f";
      ctx.fillRect(b.x, top, b.w, b.h);
      for (const [wx, wy, p] of b.windows) {
        ctx.fillStyle = p > 0.7 ? "#ffcf7a" : "#c9a2ff";
        ctx.globalAlpha = 0.55 + 0.25 * p;
        ctx.fillRect(b.x + wx, top + wy, 6, 8);
      }
      ctx.globalAlpha = 1;
    }
  };
}
