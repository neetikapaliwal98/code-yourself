// Turns an image into a grid of cells, each with a colour and a brightness (0–1).
// Every effect draws from this grid, so they all share one source of truth.

export const PALETTES = {
  photo: null,
  neon: [[124, 77, 255], [179, 136, 255], [255, 128, 220]],
  matrix: [[0, 120, 40], [0, 220, 90], [190, 255, 200]],
  gold: [[150, 80, 20], [255, 170, 60], [255, 235, 180]],
};

function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

// Map brightness onto a 3-stop palette.
export function paletteColor(palette, brightness) {
  const [lo, mid, hi] = palette;
  return brightness < 0.5
    ? mix(lo, mid, brightness * 2)
    : mix(mid, hi, (brightness - 0.5) * 2);
}

const lum = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

// Shrinking a big photo straight to a tiny grid makes it noisy (aliasing).
// Halving it step by step keeps the detail clean, like a proper resize.
function resizeCover(source, cols, rows, width, height) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  // Crop to the canvas shape (not the grid shape: cells may not be square)
  const scale = Math.max(width / sw, height / sh);
  const cropW = width / scale;
  const cropH = height / scale;

  let cur = document.createElement("canvas");
  cur.width = Math.round(cropW);
  cur.height = Math.round(cropH);
  cur.getContext("2d").drawImage(source, (sw - cropW) / 2, (sh - cropH) / 2, cropW, cropH, 0, 0, cur.width, cur.height);

  while (cur.width / 2 > cols && cur.height / 2 > rows) {
    const next = document.createElement("canvas");
    next.width = Math.round(cur.width / 2);
    next.height = Math.round(cur.height / 2);
    const c = next.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(cur, 0, 0, next.width, next.height);
    cur = next;
  }
  const out = document.createElement("canvas");
  out.width = cols;
  out.height = rows;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cur, 0, 0, cols, rows);
  return ctx.getImageData(0, 0, cols, rows).data;
}

/**
 * Sample `source` (image, video or canvas) into a grid that covers a
 * `width` x `height` canvas (object-fit: cover).
 *  - cols: number of columns (more = more detail)
 *  - cellAspect: cell height / width (ASCII characters are taller than wide)
 *  - sharpen: unsharp-mask strength, makes eyes, lips and hair edges pop
 */
export function sampleGrid(source, width, height, cols, { cellAspect = 1, sharpen = 0.8, removeBackground = true } = {}) {
  const cell = width / cols;
  const cellH = cell * cellAspect;
  const rows = Math.round(height / cellH);
  const data = resizeCover(source, cols, rows, width, height);
  const n = cols * rows;
  const px = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];

  // 1. Background: guess its colour from the top corners, then flood-fill from
  //    the edges, so only background touching the edge is removed.
  const isBg = new Uint8Array(n);
  if (removeBackground) {
    const k = Math.max(2, Math.floor(cols * 0.08));
    const corner = [0, 0, 0];
    let count = 0;
    for (let y = 0; y < k; y++) {
      for (let x = 0; x < k; x++) {
        for (const i of [y * cols + x, y * cols + cols - 1 - x]) {
          const [r, g, b] = px(i);
          corner[0] += r; corner[1] += g; corner[2] += b; count++;
        }
      }
    }
    const bg = corner.map((v) => v / count);
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // A cell is background if it's close to the wall colour, or it's a smooth
    // continuation of background next to it (handles shadows and gradients on walls).
    const stack = [];
    for (let x = 0; x < cols; x++) stack.push([x, -1]);
    for (let y = 0; y < rows; y++) stack.push([y * cols, -1], [y * cols + cols - 1, -1]);
    while (stack.length) {
      const [i, from] = stack.pop();
      if (isBg[i]) continue;
      const c = px(i);
      const near = dist(c, bg) < 48 || (from >= 0 && dist(c, px(from)) < 7 && dist(c, bg) < 110);
      if (!near) continue;
      isBg[i] = 1;
      const x = i % cols, y = (i / cols) | 0;
      if (x > 0) stack.push([i - 1, i]);
      if (x < cols - 1) stack.push([i + 1, i]);
      if (y > 0) stack.push([i - cols, i]);
      if (y < rows - 1) stack.push([i + cols, i]);
    }
  }

  // 2. Sharpen: brightness + (brightness - blurred brightness) * amount
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = lum(...px(i));
  const S = new Float32Array(n);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let sum = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
          sum += L[yy * cols + xx]; c++;
        }
      }
      const i = y * cols + x;
      S[i] = L[i] + (L[i] - sum / c) * sharpen;
    }
  }

  // 3. Auto-levels on the subject only, ignoring the extreme 1% at each end,
  //    then a gentle gamma so mid-tones (skin) get more detail.
  const vals = [];
  for (let i = 0; i < n; i++) if (!isBg[i]) vals.push(S[i]);
  vals.sort((a, b) => a - b);
  const lo = vals.length ? vals[Math.floor(vals.length * 0.01)] : 0;
  const hi = vals.length ? vals[Math.floor(vals.length * 0.99)] : 1;
  const range = Math.max(hi - lo, 0.05);

  let maxL = 0;
  for (let i = 0; i < n; i++) if (!isBg[i]) maxL = Math.max(maxL, L[i]);
  const gain = 0.95 / Math.max(maxL, 0.05);

  const cells = new Array(n);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = px(i);
    const level = Math.min(1, Math.max(0, (S[i] - lo) / range));
    const ratio = L[i] > 0.01 ? Math.min(2.5, (Math.pow(level, 0.85) * 0.95) / L[i]) : gain;
    cells[i] = {
      x: i % cols,
      y: (i / cols) | 0,
      r: Math.min(255, r * ratio),
      g: Math.min(255, g * ratio),
      b: Math.min(255, b * ratio),
      brightness: Math.pow(level, 0.85),
      isBackground: !!isBg[i],
    };
  }
  return { cols, rows, cell, cellH, cells };
}
