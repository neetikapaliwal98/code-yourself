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
function resizeCover(source, cols, rows, width, height, framed) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  // Crop to the canvas shape (not the grid shape: cells may not be square)
  const scale = Math.max(width / sw, height / sh);
  const cropW = width / scale;
  const cropH = height / scale;

  let cur = document.createElement("canvas");
  cur.width = Math.round(cropW);
  cur.height = Math.round(cropH);
  if (framed) {
    // Cut-out portrait: fit the whole width with a margin, anchored near the top,
    // so the face is never cropped and there's dark space below.
    const fs = Math.min(cur.width / sw, (cur.height * 0.74) / sh);
    cur.getContext("2d").drawImage(source, (cur.width - sw * fs) / 2, cur.height * 0.1, sw * fs, sh * fs);
  } else {
    cur.getContext("2d").drawImage(source, (sw - cropW) / 2, (sh - cropH) / 2, cropW, cropH, 0, 0, cur.width, cur.height);
  }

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
// Does the image have transparent pixels (a cut-out PNG)?
function hasTransparency(source) {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(source, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 128) return true;
  return false;
}

export function sampleGrid(source, width, height, cols, { cellAspect = 1, sharpen = 0.8, removeBackground = true, localContrast = 0, framed = false } = {}) {
  const cell = width / cols;
  const cellH = cell * cellAspect;
  const rows = Math.round(height / cellH);
  const data = resizeCover(source, cols, rows, width, height, framed && hasTransparency(source));
  const n = cols * rows;
  const px = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];

  // 1. Background: guess its colour from the top corners, then flood-fill from
  //    the edges, so only background touching the edge is removed.
  const isBg = new Uint8Array(n);
  // Transparent PNG cut-out? Then the alpha channel already tells us what's background.
  let transparent = false;
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < 128) { isBg[i] = 1; transparent = true; }
  }
  if (removeBackground && !transparent) {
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

  // 2b. Local contrast: each cell vs. its neighbourhood, so eyes, brows and
  //     the smile stand out instead of the face being one flat tone.
  if (localContrast > 0) {
    const r = Math.max(2, Math.round(cols / 16));
    const B = new Float32Array(n);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let sum = 0, c = 0;
        for (let yy = Math.max(0, y - r); yy <= Math.min(rows - 1, y + r); yy += 2) {
          for (let xx = Math.max(0, x - r); xx <= Math.min(cols - 1, x + r); xx += 2) {
            if (isBg[yy * cols + xx]) continue;
            sum += S[yy * cols + xx]; c++;
          }
        }
        B[y * cols + x] = c ? sum / c : S[y * cols + x];
      }
    }
    for (let i = 0; i < n; i++) S[i] = S[i] + (S[i] - B[i]) * 1.6 * localContrast;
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
