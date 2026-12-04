// ASCII portrait: the face is "typed out" line by line in monospace characters.
// Brighter areas use denser characters, so the text itself draws the shading.

import { PALETTES, paletteColor } from "../sampler.js";

// Monospace characters are ~1.6x taller than wide, so cells are too.
export const ASCII_GRID = { cellAspect: 1.6, sharpen: 1.2 };

// Density ramp (light → dense). Fewer, well-spaced steps keep it clean on a phone.
const RAMP = " .,:;irsXA253hMHGS#9B&@";
const GLYPHS = "01<>/{}[]=+*#;";

export function createAscii(grid, { width, height, palette = "photo" }) {
  const pal = PALETTES[palette];
  // Monospace glyphs are ~0.6em wide, so this fills each cell exactly.
  const fontSize = grid.cell / 0.6;
  const font = `600 ${fontSize}px "JetBrains Mono", Menlo, Consolas, monospace`;
  const typeSpeed = grid.rows / 3.2; // rows revealed per second

  // Pre-compute each cell's character and colour once.
  const cells = grid.cells
    .filter((c) => !c.isBackground)
    .map((c) => {
      // Extra contrast: shadows and hair thin out, the lit face stays dense.
      const level = Math.pow(c.brightness, 1.35);
      const ch = RAMP[Math.min(RAMP.length - 1, Math.floor(level * RAMP.length))];
      // Keep the photo's hue but let brightness drive how bright the text is,
      // so the face glows and the hair falls away into the dark.
      let [r, g, b] = pal ? paletteColor(pal, c.brightness) : [c.r, c.g, c.b];
      if (!pal) {
        const v = (0.2 + 0.8 * level) * 255;
        const m = Math.max(r, g, b, 1);
        [r, g, b] = [r, g, b].map((ch) => Math.min(255, (ch / m) * v * 0.6 + v * 0.4));
      }
      return { ...c, ch, color: `rgb(${r | 0},${g | 0},${b | 0})` };
    })
    .filter((c) => c.ch !== " ");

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

    // Blinking cursor while typing
    if (revealed < grid.rows && Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = "#b388ff";
      ctx.fillRect(width / 2 - grid.cell * 3, (revealed + 0.8) * grid.cellH, grid.cell * 6, grid.cellH * 0.15);
    }
  };
}
