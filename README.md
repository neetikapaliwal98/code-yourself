# code yourself 💻✨

> Bored of normal selfies? Code yourself instead.

A tiny creative-coding project that turns a selfie (or your webcam) into:

- **Drone show over the city** (full sequence): drones launch from the ground, form a spinning 3D sphere, then morph into your portrait and your name while fireworks go off.
- **Particle portrait**: thousands of glowing dots fly up and assemble into a detailed portrait.
- **ASCII portrait**: your face gets typed out line by line in code characters.

Everything runs in the browser with plain JavaScript and the Canvas API. No AI, no backend: just pixels, maths and a bit of easing.

## Run it locally

```bash
git clone https://github.com/<your-username>/code-yourself.git
cd code-yourself
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), upload a selfie and hit **Record 8s** to download a vertical 1080×1920 video.

## How it works

1. **Sampling** (`src/sampler.js`): the photo is drawn onto a tiny off-screen canvas (e.g. 150 × 267 cells), resized in halving steps so it stays sharp. Then the background is removed with an edge flood-fill, the face is sharpened (unsharp mask) and auto-levelled. Each pixel becomes a cell with a colour and a brightness value.
2. **Drone show** (`src/effects/drones.js`): every bright cell becomes a drone. Each drone starts at a random spot below the frame and eases (`easeInOutCubic`) along a slight arc to its target cell, with a small delay so the face builds from top to bottom. Additive blending plus a blurred bloom pass gives the LED glow.
3. **ASCII** (`src/effects/ascii.js`): brightness picks a character from a density ramp (` .,:;irsXA253hMHGS#9B&@`), with extra contrast so the lit face stays dense and shadows thin out. New lines flicker through code glyphs before they settle, like the face is being typed.
4. **Drone show sequence** (`src/effects/droneshow.js`): target points come from bright areas (on a neat checkerboard grid) plus Sobel edges (eyes, lips, hair outline). Your name is drawn on a hidden canvas and sampled into points. Each drone first flies to a spot on a Fibonacci sphere (evenly spread points) that rotates with simple 3D perspective, then eases to its portrait point.
5. **Recording** (`src/main.js`): `canvas.captureStream()` plus `MediaRecorder` exports the animation as a video.

## Project structure

```
code-yourself/
├── index.html
├── src/
│   ├── main.js          # UI, image/webcam loading, recording
│   ├── sampler.js       # image → grid of colour + brightness
│   ├── style.css
│   └── effects/
│       ├── droneshow.js # full drone show: sphere → portrait → name
│       ├── drones.js    # particle portrait effect
│       └── ascii.js     # ASCII portrait effect
└── package.json
```

## Ideas to extend

- Drones that form a heart or text after the face
- Live webcam mode (re-sample every frame)
- Export straight to MP4 with `ffmpeg.wasm`

Made by **Nikki** · [@nikkilogsoff](https://instagram.com/nikkilogsoff)

MIT licensed.
