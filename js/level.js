// Hardcoded single cavern level: 200 x 60 tiles of rock with carved corridors
// and caverns, exactly one landing pad and exactly one fuel depot.
// Deterministic (seeded) so every run gets the identical map.

import { TILE, LEVEL_W, LEVEL_H, T } from './config.js';

function makeRng(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildLevel() {
  const rng = makeRng(0x5eed_1234);
  const tiles = new Uint8Array(LEVEL_W * LEVEL_H).fill(T.ROCK);

  const idx = (x, y) => y * LEVEL_W + x;
  const carve = (x, y, r, kind = T.EMPTY) => {
    const x0 = Math.max(1, Math.floor(x - r));
    const x1 = Math.min(LEVEL_W - 2, Math.ceil(x + r));
    const y0 = Math.max(1, Math.floor(y - r));
    const y1 = Math.min(LEVEL_H - 2, Math.ceil(y + r));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const dx = tx - x;
        const dy = (ty - y) * 1.35; // caverns are wider than they are tall
        if (dx * dx + dy * dy <= r * r) tiles[idx(tx, ty)] = kind;
      }
    }
  };

  // main horizontal galleries
  const rows = [6, 14, 22, 30, 38, 46, 54];
  for (const r of rows) {
    for (let x = 2; x < LEVEL_W - 2; x++) {
      for (let y = r - 2; y <= r + 2; y++) tiles[idx(x, y)] = T.EMPTY;
    }
  }

  // vertical shafts linking the galleries
  for (let x = 6; x < LEVEL_W - 6; x += 9 + Math.floor(rng() * 7)) {
    for (let i = 0; i < rows.length - 1; i++) {
      if (rng() < 0.42) continue;
      for (let y = rows[i] - 2; y <= rows[i + 1] + 2; y++) {
        for (let dx = -2; dx <= 2; dx++) tiles[idx(x + dx, y)] = T.EMPTY;
      }
    }
  }

  // blobby caverns
  for (let i = 0; i < 42; i++) {
    const cx = 8 + rng() * (LEVEL_W - 16);
    const cy = 6 + rng() * (LEVEL_H - 12);
    carve(cx, cy, 4 + rng() * 6);
  }

  // rough rock walls: keep the border solid
  for (let x = 0; x < LEVEL_W; x++) {
    tiles[idx(x, 0)] = T.ROCK;
    tiles[idx(x, LEVEL_H - 1)] = T.ROCK;
  }
  for (let y = 0; y < LEVEL_H; y++) {
    tiles[idx(0, y)] = T.ROCK;
    tiles[idx(LEVEL_W - 1, y)] = T.ROCK;
  }

  // --- exactly one landing pad: a 8 x 1 strip of pad tiles on a gallery floor
  const padX = 10, padY = rows[0] + 3;
  for (let x = padX; x < padX + 8; x++) tiles[idx(x, padY)] = T.PAD;
  for (let x = padX - 1; x <= padX + 8; x++) {
    for (let y = padY - 6; y < padY; y++) tiles[idx(x, y)] = T.EMPTY;
  }

  // --- exactly one fuel depot, deeper in the cavern
  const depotX = 132, depotY = rows[4] + 3;
  for (let x = depotX; x < depotX + 4; x++) tiles[idx(x, depotY)] = T.DEPOT;
  for (let x = depotX - 2; x <= depotX + 5; x++) {
    for (let y = depotY - 7; y < depotY; y++) tiles[idx(x, y)] = T.EMPTY;
  }

  return {
    tiles,
    w: LEVEL_W,
    h: LEVEL_H,
    pxW: LEVEL_W * TILE,
    pxH: LEVEL_H * TILE,
    pad: { x: padX, y: padY, w: 8, h: 1 },
    depot: { x: depotX, y: depotY, w: 4, h: 1 },
    spawn: { x: (padX + 4) * TILE, y: (padY - 1) * TILE },
    at(x, y) {
      if (x < 0 || y < 0 || x >= LEVEL_W || y >= LEVEL_H) return T.ROCK;
      return tiles[y * LEVEL_W + x];
    },
    solid(x, y) {
      const t = this.at(x, y);
      return t !== T.EMPTY;
    },
    set(x, y, kind) {
      if (x < 0 || y < 0 || x >= LEVEL_W || y >= LEVEL_H) return;
      tiles[y * LEVEL_W + x] = kind;
    },
  };
}
