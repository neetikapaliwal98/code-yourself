// ASCII portrait: the face is "typed out" line by line in monospace characters.
// Brighter areas use denser characters, so the text itself draws the shading.

import { PALETTES, paletteColor } from "../sampler.js";

// Monospace characters are ~1.6x taller than wide, so cells are too.
export const ASCII_GRID = { cellAspect: 1.6, sharpen: 0, localContrast: 0.7, framed: true };

// Density ramp (light → dense). Fewer, well-spaced steps keep it clean on a phone.
const RAMP = " .:-=+*#%@";
const GLYPHS = "01<>/{}[]=+*#;";

export function createAscii(grid, { width, height, palette = "photo" }) {
  const pal = PALETTES[palette];
  // Monospace glyphs are ~0.6em wide, so this fills each cell exactly.
  const fontSize = grid.cell / 0.6;
  const font = `800 ${fontSize}px "JetBrains Mono", Menlo, Consolas, monospace`;
  const typeSpeed = grid.rows / 3.2; // rows revealed per second

  // Pre-compute each cell's character and colour once.
  const cells = grid.cells
    .filter((c) => !c.isBackground)
    .map((c) => {
      const level = c.brightness;
      const ch = RAMP[Math.min(RAMP.length - 1, Math.floor(level * RAMP.length))];
      let r, g, b;
      if (pal) [r, g, b] = paletteColor(pal, level);
      else if (palette === "photo-color") [r, g, b] = [c.r, c.g, c.b];
      else {
        // Soft warm-white text, brightness follows the shading
        // Warm white with a hint of your real colours; brightness follows shading
        const v = Math.min(1, 0.22 + 1.0 * Math.pow(level, 0.85));
        const m = Math.max(c.r, c.g, c.b, 1);
        [r, g, b] = [[255, 0.65], [232, 0.65], [236, 0.65]].map(([base, k], j) =>
          Math.min(255, (base * k + (255 * [c.r, c.g, c.b][j]) / m * (1 - k)) * v));
      }
      // Fade out the lower part so the portrait ends softly
      const fade = c.y > grid.rows * 0.68 ? Math.max(0, 1 - (c.y - grid.rows * 0.68) / (grid.rows * 0.12)) : 1;
      if (fade <= 0) return { ...c, ch: " " };
      [r, g, b] = [r * fade, g * fade, b * fade];
      return { ...c, ch, color: `rgb(${r | 0},${g | 0},${b | 0})` };
    })
    .filter((c) => c.ch !== " ");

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
