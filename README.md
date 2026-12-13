# code yourself 💻✨

> Bored of normal selfies? Code yourself instead.

✨ **Try it live:** https://neetikapaliwal98.github.io/code-yourself/

A tiny creative-coding project that turns a selfie (or your webcam) into:

- **Christmas lights curtain** 🎄: a curtain of fairy lights drops down in a cosy dark room, switches on with a flicker, runs rainbow colour chases, then a warm wave sweeps out from your face and only the bulbs that draw your portrait stay lit. Your name twinkles below in coloured bulbs.
- **Drone show over the lake** (full sequence): drone lights wake up on a mountain lake under the aurora, rise in a twisting double helix, fold into a `</>` symbol, then ripple out into your portrait while your name types itself in below. Everything reflects in the water.
- **Particle portrait**: thousands of glowing dots fly up and assemble into a detailed portrait.
- **ASCII portrait**: your face gets typed out line by line in code characters.

Everything runs in the browser with plain JavaScript and the Canvas API. No AI, no backend: just pixels, maths and a bit of easing.

## Run it locally

```bash
git clone https://github.com/neetikapaliwal98/code-yourself.git
cd code-yourself
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173) and upload a selfie.

- **Format**: *Full screen 16:9* fills your laptop screen (perfect for filming the screen with your phone), *Phone 9:16* is a vertical reel.
- Press **F** (or the *Full screen* button) to go edge-to-edge; the show restarts from the first frame. Press **R** to replay.
- **Record video** downloads the animation as a video file.

### Best results: use a cut-out photo

Upload a **transparent PNG** of just you (no background). The app detects the transparency and frames you properly.

- iPhone: open the photo, long-press on yourself → *Copy* / *Share* → save as PNG
- Or use any background remover (remove.bg, Canva, Photoshop)

A well-lit, smiling photo where your face fills a good part of the frame works best.

## How it works

1. **Sampling** (`src/sampler.js`): the photo is drawn onto a tiny off-screen canvas (e.g. 150 × 267 cells), resized in halving steps so it stays sharp. Then the background is removed with an edge flood-fill, the face is sharpened (unsharp mask) and auto-levelled. Each pixel becomes a cell with a colour and a brightness value.
2. **Drone show** (`src/effects/drones.js`): every bright cell becomes a drone. Each drone starts at a random spot below the frame and eases (`easeInOutCubic`) along a slight arc to its target cell, with a small delay so the face builds from top to bottom. Additive blending plus a blurred bloom pass gives the LED glow.
3. **ASCII** (`src/effects/ascii.js`): brightness picks a character from a density ramp (` .,:;irsXA253hMHGS#9B&@`), with extra contrast so the lit face stays dense and shadows thin out. New lines flicker through code glyphs before they settle, like the face is being typed.
4. **Portrait points** (`src/lineart.js`): the photo is blurred slightly (skin smoothing), then **local contrast** compares each pixel with its neighbourhood, so eyes, brows and the smile show up as natural dark gaps in the lit face. Canny-style edges (Sobel, non-maximum suppression, hysteresis) add dotted lines for hair strands and the silhouette. Drones are spaced evenly with an occupancy grid; brighter skin gets bigger, brighter LEDs.
5. **Drone show sequence** (`src/effects/droneshow.js`): lights wake up on the water, rise along a rotating double helix, fold into `</>` (text drawn on a hidden canvas and sampled into points), then ripple outwards from the face into the portrait. Your name types in letter by letter. The lake is a mirrored, wave-shifted copy of the sky drawn in thin strips.
6. **Christmas lights** (`src/effects/lights.js`): bulbs sit on vertical strands (a real curtain-light layout). Each bulb averages the portrait tone under it; glowing bulbs are pre-rendered sprites drawn with additive blending. The timeline is just maths on `t`: drop → flicker on → chase (`sin(row - t)`) → a radial "warm wave" from the face.
7. **Recording** (`src/main.js`): `canvas.captureStream()` plus `MediaRecorder` exports the animation as a video.

## Project structure

```
code-yourself/
├── index.html
├── src/
│   ├── main.js          # UI, image/webcam loading, recording
│   ├── sampler.js       # image → grid of colour + brightness
│   ├── lineart.js       # photo → pretty portrait points (smoothing, local contrast, edges)
│   ├── style.css
│   └── effects/
│       ├── lights.js    # Christmas lights curtain
│       ├── droneshow.js # full show: water → helix → </> → portrait + name
│       ├── drones.js    # particle portrait effect
│       └── ascii.js     # ASCII portrait effect
└── package.json
```

## Ideas to extend

- Drones that form a heart after the name
- Live webcam mode (re-sample every frame)
- Export straight to MP4 with `ffmpeg.wasm`

Made by **Nikki** · [@nikkilogsoff](https://instagram.com/nikkilogsoff)

MIT licensed.
