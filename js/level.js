// Hand-made cavern maps. Level 1 is the FA-r1 deterministic carve (seeded, so
// every run gets the identical map); level 2 is written down as a fixed data
// array - one character per 2x2 tile block, no random generation at all.
// Both levels get a fort built into them (see js/fort.js).

import {
  TILE, LEVEL_W, LEVEL_H, T, LEVELS,
} from './config.js';
import { buildFort, fortContains } from './fort.js';

function makeRng(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// level 1: the FA-r1 cavern, carve-for-carve identical
export function buildLevel1() {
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

  const level = {
    tiles,
    id: 1,
    w: LEVEL_W,
    h: LEVEL_H,
    pxW: LEVEL_W * TILE,
    pxH: LEVEL_H * TILE,
    pad: { x: padX, y: padY, w: 8, h: 1 },
    depot: { x: depotX, y: depotY, w: 4, h: 1 },
    spawn: { x: (padX + 4) * TILE, y: (padY - 1) * TILE },
    roster: LEVELS[0],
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
  attachFort(level, LEVEL1_FORT);
  return level;
}

// ---------------------------------------------------------------------------
// FA-r3: the fort of cavern 1, a plated block in the right half of the map.
// The two big doors sit in the roof so a plasma bomb can actually reach them;
// blowing one opens a shaft down into the interior where the device waits.
// ---------------------------------------------------------------------------

const LEVEL1_FORT = {
  x0: 146, y0: 33, x1: 190, y1: 56,
  wall: 2,
  doors: [
    { x: 152, y: 33, w: 9, h: 2 },
    { x: 176, y: 33, w: 9, h: 2 },
  ],
  device: { x: 164, y: 44, w: 8, h: 6 },
};

// the fort of cavern 2: bigger walls, two wider doors, deeper device
const LEVEL2_FORT = {
  x0: 132, y0: 10, x1: 195, y1: 55,
  wall: 4,
  doors: [
    { x: 140, y: 10, w: 16, h: 4 },
    { x: 172, y: 10, w: 16, h: 4 },
  ],
  device: { x: 157, y: 28, w: 10, h: 8 },
};

function attachFort(level, spec) {
  level.fortSpec = spec;
  level.fort = buildFort(level, spec);
  level.inFortTile = function inFortTile(tx, ty) {
    return fortContains(this.fort, tx, ty);
  };
  level.inFortPx = function inFortPx(x, y) {
    return this.inFortTile(Math.floor(x / TILE), Math.floor(y / TILE));
  };
  return level;
}

// ---------------------------------------------------------------------------
// cavern 2: fixed map data. '#' rock, '.' open, 'P' landing pad, 'E' depot.
// 100 x 30 blocks at 2x2 tiles per block = 200 x 60 tiles.
// ---------------------------------------------------------------------------

export const LEVEL2_SCALE = 2;

export const LEVEL2_MAP = [
  '####################################################################################################',
  '####################################################################################################',
  '####.............................................................................................###',
  '####.............................................................................................###',
  '####.............................................................................................###',
  '######...#PPPPPPPP######.#####...###########.###########...#########################################',
  '######...###########.........#...########.......########...#########################################',
  '######...###.######..............######...........######...#########################################',
  '######..........####.........#...######...........######...#########################################',
  '######...........#######.#####...#####.............#####...#########################################',
  '######............############...######...........######...#########################################',
  '######...........#############...######...........######...#########################################',
  '######..........##############...########.......########...#########################################',
  '######...###.#################...###########.###########...#########################################',
  '####.............................................................###################################',
  '####.............................................................###################################',
  '####.............................................................###################################',
  '######...#...............#####...#######EEE#.#.........#...#########################################',
  '######...##................###...#######...................#########################################',
  '######...###...............###...#####.................#...#########################################',
  '######...####...............##...#####................##...#########################################',
  '######...#####.............##########...............####...#########################################',
  '######...#####.............###########.............#####...#########################################',
  '######...#######.........#############.............#####...#########################################',
  '####.............................................................###################################',
  '####.............................................................###################################',
  '####.............................................................###################################',
  '######...#######################.................#######...#########################################',
  '##################################.............#####################################################',
  '####################################################################################################',
];

export function buildLevel2() {
  const S = LEVEL2_SCALE;
  const rows = LEVEL2_MAP;
  const tiles = new Uint8Array(LEVEL_W * LEVEL_H).fill(T.ROCK);
  const idx = (x, y) => y * LEVEL_W + x;
  const charAt = (bx, by) => (rows[by] ? (rows[by][bx] || '#') : '#');

  let pad = null, depot = null;
  for (let by = 0; by < rows.length; by++) {
    for (let bx = 0; bx < rows[by].length; bx++) {
      const ch = charAt(bx, by);
      let kind = T.ROCK;
      if (ch === '.') kind = T.EMPTY;
      else if (ch === 'P') kind = T.PAD;
      else if (ch === 'E') kind = T.DEPOT;
      if (kind !== T.ROCK) {
        if (!pad && kind === T.PAD) pad = { x: bx * S, y: by * S, w: 0, h: S };
        if (!depot && kind === T.DEPOT) depot = { x: bx * S, y: by * S, w: 0, h: S };
      }
      for (let dy = 0; dy < S; dy++) {
        for (let dx = 0; dx < S; dx++) {
          const tx = bx * S + dx, ty = by * S + dy;
          if (tx < LEVEL_W && ty < LEVEL_H) tiles[idx(tx, ty)] = kind;
        }
      }
      // widen the recorded pad / depot runs
      if (pad && ch === 'P' && by * S === pad.y) pad.w += S;
      if (depot && ch === 'E' && by * S === depot.y) depot.w += S;
    }
  }

  // keep the border rock solid no matter what the data says
  for (let x = 0; x < LEVEL_W; x++) { tiles[idx(x, 0)] = T.ROCK; tiles[idx(x, LEVEL_H - 1)] = T.ROCK; }
  for (let y = 0; y < LEVEL_H; y++) { tiles[idx(0, y)] = T.ROCK; tiles[idx(LEVEL_W - 1, y)] = T.ROCK; }

  const level = {
    tiles,
    id: 2,
    w: LEVEL_W,
    h: LEVEL_H,
    pxW: LEVEL_W * TILE,
    pxH: LEVEL_H * TILE,
    pad,
    depot,
    spawn: { x: (pad.x + pad.w / 2) * TILE, y: (pad.y - 1) * TILE },
    roster: LEVELS[1],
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
  attachFort(level, LEVEL2_FORT);
  return level;
}

// buildLevel(1) keeps the FA-r1/FA-r2 cavern untouched (default argument, so
// every existing test keeps calling it the same way); buildLevel(2) is the
// FA-r3 cavern.
export function buildLevelOf(id) {
  return id === 2 ? buildLevel2() : buildLevel1();
}

// FA-r1 / FA-r2 call sites keep using buildLevel() and get cavern 1, as before.
export { buildLevel1 as buildLevel };
