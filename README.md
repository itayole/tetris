# שילוב טטריס · Shiluv Tetris

A small browser Tetris where the bricks are Shiluv's logo cubes. Runs as a
static site inside an `nginx:alpine` container — built to live on the QNAP
TS-464.

## Features
- Classic 10×20 Tetris: 7 tetrominoes, rotation with wall-kicks, ghost piece,
  line clears, scoring, levels.
- Each shape is rendered as a rounded **Shiluv logo cube** in a brand color.
- Hebrew RTL UI.
- Keyboard **and** on-screen touch controls (phones/tablets).
- **30-second session timer** with an on/off toggle. When on, the game freezes
  at 0:30 and shows the "go back to work" message + an embedded joke.

## Controls
| Action | Key |
|---|---|
| Move | ◀ ▶ arrows |
| Rotate | ▲ / X |
| Soft drop | ▼ |
| Hard drop | Space |
| Pause | P |

## Run locally
Any static server works, e.g.:
```bash
python -m http.server 8088
# then open http://localhost:8088
```

## Build & publish (per Shiluv workflow)
```bash
docker build -t ghcr.io/itayole/shiluv-tetris:latest .
docker tag  ghcr.io/itayole/shiluv-tetris:latest ghcr.io/itayole/shiluv-tetris:0.1.0
docker push ghcr.io/itayole/shiluv-tetris:latest
docker push ghcr.io/itayole/shiluv-tetris:0.1.0
```

## Deploy on QNAP
```bash
docker-compose pull && docker-compose up -d
```
Then browse to `http://<qnap-ip>:8088`.

## Customization hooks
- **Joke text** — `JOKES` array in `game.js` (placeholder until final copy).
- **Cutoff message** — `#stopTitle` in `index.html`.
- **Shape → color map** — `COLORS` in `game.js`.
- **Session length** — `SESSION_SECONDS` in `game.js`.
- The real cube PNGs are bundled in `assets/cubes/` for future photographic
  tiling (see `drawCube()` in `game.js`).
