// Turns a photo into "drone points" that look like a clean portrait illustration:
//   - smooth the skin (blur) so pores and noise don't become dots
//   - find real contours (Canny-style edges): eyes, brows, lips, smile, jaw, hair strands
//   - place drones evenly along those lines, like dotted ink
//   - add a soft, sparse dot shading on the lit parts of the face
// This is what keeps the face pretty instead of a flat, washed-out "ghost".

const lum = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/**
 * @param source  image / canvas (transparent PNG cut-outs work best)
 * @param box     {x, y, w, h} where the portrait goes on the 1080x1920 canvas
 * @param opts    spacing: px between drones on a line, fillSpacing: px for shading grid
 * @returns [{x, y, kind: "line"|"fill", tone, r, g, b}]
 */
/**
 * Analyse a photo for portrait effects. Returns maps at half resolution:
 * T (levelled brightness), local (local-contrast tone), edge (contour pixels),
 * mask (subject), plus helpers. Shared by the drone show and the lights effect.
 */
export function analyzePortrait(source, box, { detail = 1 } = {}) {
  // Work at half resolution: plenty of detail, fast enough for the browser.
  const S = 0.5 * detail;
  const W = Math.round(box.w * S);
  const H = Math.round(box.h * S);

  const sw = source.naturalWidth || source.width;
  const sh = source.naturalHeight || source.height;
  const scale = Math.max(W / sw, H / sh);
  const dw = sw * scale, dh = sh * scale;
  // Anchor to the top so the head is never cut off
  const dx = (W - dw) / 2, dy = 0;

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, dx, dy, dw, dh);
  const raw = ctx.getImageData(0, 0, W, H).data;

  // Skin smoothing: a soft blur before edge detection
  ctx.clearRect(0, 0, W, H);
  ctx.filter = `blur(${2.2 * detail}px)`;
  ctx.drawImage(source, dx, dy, dw, dh);
  ctx.filter = "none";
  const soft = ctx.getImageData(0, 0, W, H).data;

  // Subject mask: transparent pixels (cut-out PNG) are background
  const n = W * H;
  const mask = new Uint8Array(n);
  let hasAlpha = false;
  for (let i = 0; i < n; i++) {
    mask[i] = raw[i * 4 + 3] > 128 ? 1 : 0;
    if (!mask[i]) hasAlpha = true;
  }
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = mask[i] ? lum(soft[i * 4], soft[i * 4 + 1], soft[i * 4 + 2]) : 0;

  // Auto-levels on the subject (2%–98%)
  const vals = [];
  for (let i = 0; i < n; i += 3) if (mask[i]) vals.push(L[i]);
  vals.sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * 0.02)] ?? 0;
  const hi = vals[Math.floor(vals.length * 0.98)] ?? 1;
  const T = new Float32Array(n);
  for (let i = 0; i < n; i++) T[i] = mask[i] ? Math.min(1, Math.max(0, (L[i] - lo) / (hi - lo || 1))) : 0;

  // Local contrast: compare each pixel with its neighbourhood. This is what makes
  // eyes, brows, nostrils and the smile line show up as gaps in the lit face,
  // instead of the whole face becoming one flat bright blob.
  const boxBlur = (src, r) => {
    const tmp = new Float32Array(n), out = new Float32Array(n);
    for (let y = 0; y < H; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[y * W + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) {
        tmp[y * W + x] = acc / (2 * r + 1);
        acc += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) {
        out[y * W + x] = acc / (2 * r + 1);
        acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
      }
    }
    return out;
  };
  // Mask-normalised blur: background doesn't count as "dark", otherwise the
  // whole outline of the hair would light up.
  const r = Math.round(10 * detail);
  const BT = boxBlur(T, r);
  const BM = boxBlur(Float32Array.from(mask), r);
  const B = new Float32Array(n);
  for (let i = 0; i < n; i++) B[i] = BM[i] > 0.01 ? BT[i] / BM[i] : 0;
  const local = new Float32Array(n);
  for (let i = 0; i < n; i++) local[i] = mask[i] ? Math.min(1, Math.max(0, 0.5 + (T[i] - B[i]) * 1.7 + (T[i] - 0.5) * 0.7)) : 0;

  // Sobel gradients
  const mag = new Float32Array(n);
  const dir = new Uint8Array(n); // 0: horizontal edge, 1: /, 2: vertical, 3: \
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const gx = T[i - W + 1] + 2 * T[i + 1] + T[i + W + 1] - T[i - W - 1] - 2 * T[i - 1] - T[i + W - 1];
      const gy = T[i + W - 1] + 2 * T[i + W] + T[i + W + 1] - T[i - W - 1] - 2 * T[i - W] - T[i - W + 1];
      mag[i] = Math.hypot(gx, gy);
      const a = ((Math.atan2(gy, gx) * 180) / Math.PI + 180) % 180;
      dir[i] = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3;
    }
  }

  // Non-maximum suppression: keep only the thin centre line of each edge
  const thin = new Float32Array(n);
  const off = [[1, 0], [1, 1], [0, 1], [-1, 1]];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const [ox, oy] = off[dir[i]];
      const m = mag[i];
      if (m >= mag[i + oy * W + ox] && m >= mag[i - oy * W - ox]) thin[i] = m;
    }
  }

  // Hysteresis thresholds from the subject's own edge strengths
  const mags = [];
  for (let i = 0; i < n; i += 2) if (thin[i] > 0 && mask[i]) mags.push(thin[i]);
  mags.sort((a, b) => a - b);
  const high = mags[Math.floor(mags.length * 0.84)] ?? 1;
  const low = high * 0.55;
  const edge = new Uint8Array(n);
  const stack = [];
  for (let i = 0; i < n; i++) if (thin[i] >= high) { edge[i] = 1; stack.push(i); }
  while (stack.length) {
    const i = stack.pop();
    for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) {
      const j = i + d;
      if (j >= 0 && j < n && !edge[j] && thin[j] >= low) { edge[j] = 1; stack.push(j); }
    }
  }
  // Outline of the cut-out (hair and shoulders silhouette)
  if (hasAlpha) {
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (mask[i] && (!mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W])) edge[i] = 1;
      }
    }
  }

  const silhouette = (i) => hasAlpha && (!mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W]);
  return { W, H, S, n, raw, mask, T, local, edge, thin, hasAlpha, silhouette };
}

export function portraitPoints(source, box, { spacing = 9, fillSpacing = 9, detail = 1 } = {}) {
  const { W, H, S, n, raw, mask, T, local, edge, thin, silhouette } = analyzePortrait(source, box, { detail });
  // Place drones along edges with even spacing (occupancy grid)
  const sp = spacing * S;
  const cell = sp * 0.7;
  const gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
  const occ = new Uint8Array(gw * gh);
  const free = (x, y) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let yy = cy - 1; yy <= cy + 1; yy++) {
      for (let xx = cx - 1; xx <= cx + 1; xx++) {
        if (xx >= 0 && yy >= 0 && xx < gw && yy < gh && occ[yy * gw + xx]) return false;
      }
    }
    return true;
  };
  const take = (x, y) => (occ[Math.floor(y / cell) * gw + Math.floor(x / cell)] = 1);

  const hash = (x, y) => {
    const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return h - Math.floor(h);
  };
  // Fade out towards the bottom so the portrait ends softly (head + shoulders)
  // (a smooth dim-out, not random holes, so the neck never looks speckled)
  const fadeFrom = H * 0.8;
  const fadeAt = (y) => (y > fadeFrom ? Math.max(0, 1 - (y - fadeFrom) / ((H - fadeFrom) * 0.7)) : 1);

  const pts = [];
  const push = (x, y, kind, tone) => {
    const i = y * W + x;
    pts.push({
      x: box.x + x / S,
      y: box.y + y / S,
      kind,
      tone,
      r: raw[i * 4], g: raw[i * 4 + 1], b: raw[i * 4 + 2],
    });
  };

  // Strongest edges first, so eyes and lips get their drones before weak lines
  const order = [];
  // Lines only where it's darker (hair strands) or on the silhouette. On the face,
  // features like eyes and lips stay as soft dark gaps in the lit dots, which
  // looks far more natural than tracing them with bright outlines.
  for (let i = 0; i < n; i++) if (edge[i] && mask[i] && (T[i] < 0.38 || silhouette(i))) order.push(i);
  order.sort((a, b) => thin[b] - thin[a]);
  for (const i of order) {
    const x = i % W, y = (i / W) | 0;
    const f = fadeAt(y);
    if (f < 0.3 || !free(x, y)) continue;
    take(x, y);
    push(x, y, "line", f);
  }

  // Soft shading: staggered grid, only on lit areas, gentler than the lines
  const fs = fillSpacing * S;
  for (let y = fs / 2, row = 0; y < H; y += fs * 0.87, row++) {
    for (let x = (row % 2 ? fs / 2 : 0) + fs / 4; x < W; x += fs) {
      const xi = Math.round(x), yi = Math.round(y);
      const i = yi * W + xi;
      if (yi >= H || xi >= W || !mask[i]) continue;
      const t = local[i];
      // Soft threshold: mid-tones fade in gradually, shadows stay dark
      // Crisp threshold (no random speckles): dim areas simply get smaller dots
      const keep = Math.min(1, Math.max(0, (t - 0.38) / 0.22));
      const f = fadeAt(yi);
      if (keep * f < 0.3 || !free(xi, yi)) continue;
      push(xi, yi, "fill", t * (0.55 + 0.45 * keep) * f);
    }
  }
  return pts;
}
