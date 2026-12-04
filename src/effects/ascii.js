// ASCII portrait: the face is "typed out" line by line in monospace characters.
// Brighter areas use denser characters, so the text itself draws the shading.

import { PALETTES, paletteColor } from "../sampler.js";
import { analyzePortrait } from "../lineart.js";

function hasCutout(source) {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(source, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 128) return true;
  return false;
}

// Monospace characters are ~1.6x taller than wide, so cells are too.
export const ASCII_GRID = { cellAspect: 1.6, sharpen: 0, localContrast: 0.7, framed: true };

// Density ramp (light → dense). Fewer, well-spaced steps keep it clean on a phone.
const RAMP = " .:-=+*#%@";
const GLYPHS = "01<>/{}[]=+*#;";

export function createAscii(grid, { width, height, palette = "photo", source }) {
  const pal = PALETTES[palette];
  // Monospace glyphs are ~0.6em wide, so this fills each cell exactly.
  const fontSize = grid.cell / 0.6;
  const font = `800 ${fontSize}px "JetBrains Mono", Menlo, Consolas, monospace`;
  const typeSpeed = grid.rows / 3.2; // rows revealed per second

  const colorFor = (level, r0, g0, b0, fade) => {
    let r, g, b;
    if (pal) [r, g, b] = paletteColor(pal, level);
    else if (palette === "photo-color") [r, g, b] = [r0, g0, b0];
    else {
      // Warm white with a hint of your real colours; brightness follows shading
      const v = Math.min(1, 0.22 + 1.0 * Math.pow(level, 0.85));
      const m = Math.max(r0, g0, b0, 1);
      [r, g, b] = [[255, 0.7], [232, 0.7], [236, 0.7]].map(([base, k], j) =>
        Math.min(255, (base * k + ((255 * [r0, g0, b0][j]) / m) * (1 - k)) * v));
    }
    return `rgb(${(r * fade) | 0},${(g * fade) | 0},${(b * fade) | 0})`;
  };
  const charFor = (level) => RAMP[Math.min(RAMP.length - 1, Math.floor(level * RAMP.length))];

  let cells = [];
  if (source && hasCutout(source)) {
    // Cut-out photo: use the same smoothed, local-contrast analysis as the drone
    // show, so the face reads clearly and the skin looks soft (no harsh edges).
    const aspect = (source.naturalWidth || source.width) / (source.naturalHeight || source.height);
    let box;
    if (width > height) {
      const h = height * 0.86, w = h * aspect;
      box = { x: (width - w) / 2, y: height * 0.07, w, h };
    } else {
      const w = width * 0.94, h = w / aspect;
      box = { x: (width - w) / 2, y: height * 0.1, w, h };
    }
    const A = analyzePortrait(source, box);
    const x0 = Math.floor(box.x / grid.cell), x1 = Math.ceil((box.x + box.w) / grid.cell);
    const y0 = Math.floor(box.y / grid.cellH), y1 = Math.ceil((box.y + box.h) / grid.cellH);
    for (let gy = y0; gy < y1; gy++) {
      for (let gx = x0; gx < x1; gx++) {
        // average the analysis over this character's cell
        const ax0 = Math.floor((gx * grid.cell - box.x) * A.S), ax1 = Math.floor(((gx + 1) * grid.cell - box.x) * A.S);
        const ay0 = Math.floor((gy * grid.cellH - box.y) * A.S), ay1 = Math.floor(((gy + 1) * grid.cellH - box.y) * A.S);
        let sum = 0, cov = 0, tot = 0, r = 0, g = 0, b = 0;
        for (let ay = Math.max(0, ay0); ay <= Math.min(A.H - 1, ay1); ay++) {
          for (let ax = Math.max(0, ax0); ax <= Math.min(A.W - 1, ax1); ax++) {
            const i = ay * A.W + ax;
            tot++;
            if (!A.mask[i]) continue;
            cov++; sum += A.local[i];
            r += A.raw[i * 4]; g += A.raw[i * 4 + 1]; b += A.raw[i * 4 + 2];
          }
        }
        if (!tot || cov / tot < 0.5) continue;
        const level = Math.min(1, Math.max(0, (sum / cov - 0.12) / 0.8));
        const fy = (gy * grid.cellH - box.y) / box.h;
        const fade = fy > 0.85 ? Math.max(0, 1 - (fy - 0.85) / 0.15) : 1;
        const ch = charFor(level);
        if (ch === " " || fade <= 0) continue;
        cells.push({ x: gx, y: gy, ch, color: colorFor(level, r / cov, g / cov, b / cov, fade) });
      }
    }
  } else {
    // Regular photo: use the sampled grid (background removed by colour)
    let minRow = grid.rows, maxRow = 0;
    for (const c of grid.cells) if (!c.isBackground) { minRow = Math.min(minRow, c.y); maxRow = Math.max(maxRow, c.y); }
    const fadeStart = minRow + (maxRow - minRow) * 0.85;
    const fadeLen = Math.max(1, (maxRow - minRow) * 0.15);
    for (const c of grid.cells) {
      if (c.isBackground) continue;
      const fade = c.y > fadeStart ? Math.max(0, 1 - (c.y - fadeStart) / fadeLen) : 1;
      const ch = charFor(c.brightness);
      if (ch === " " || fade <= 0) continue;
      cells.push({ x: c.x, y: c.y, ch, color: colorFor(c.brightness, c.r, c.g, c.b, fade) });
    }
  }

  const bloom = document.createElement("canvas");
  bloom.width = width / 4;
  bloom.height = height / 4;
  const bctx = bloom.getContext("2d");

  return function draw(ctx, t) {
    ctx.fillStyle = "#050409";
    ctx.fillRect(0, 0, width, height);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const revealed = t * typeSpeed;

    for (const c of cells) {
      if (c.y > revealed) continue;
      const age = revealed - c.y;
      let ch = c.ch;
      // The newest lines flicker through code glyphs before they settle.
      if (age < 1.5) {
        ch = GLYPHS[(c.x * 7 + Math.floor(t * 30)) % GLYPHS.length];
        ctx.fillStyle = "#e6dcff";
      } else {
        ctx.fillStyle = c.color;
      }
      ctx.fillText(ch, (c.x + 0.5) * grid.cell, (c.y + 0.5) * grid.cellH);
    }

    // Soft glow so the text looks like it's lit from behind the screen
    bctx.clearRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(2px)";
    bctx.drawImage(ctx.canvas, 0, 0, bloom.width, bloom.height);
    bctx.filter = "none";
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.8;
    ctx.drawImage(bloom, 0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    // Blinking cursor while typing
    if (revealed < grid.rows && Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = "#b388ff";
      ctx.fillRect(width / 2 - grid.cell * 3, (revealed + 0.8) * grid.cellH, grid.cell * 6, grid.cellH * 0.15);
    }
  };
}
