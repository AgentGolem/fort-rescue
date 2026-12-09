// FA-r2 roster: laser turrets, self-propelled mines and prisoners.
// Pure data + math (no DOM), so the headless logic test can drive it directly.

import {
  TILE, T, CHOPPER as C, ENEMY, PRISONER, SCORE,
} from './config.js';
import { box, speed } from './chopper.js';

function makeRng(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// entities
// ---------------------------------------------------------------------------

export function createTurret(tx, ty, mount) {
  const cfg = ENEMY.turret;
  const y = mount === 'ceiling'
    ? (ty + 1) * TILE + cfg.h / 2     // hangs below the ceiling tile ty
    : ty * TILE - cfg.h / 2;          // stands on top of floor tile ty
  return {
    kind: 'turret',
    tx, ty, mount,
    x: tx * TILE + TILE / 2,
    y,
    hp: cfg.hp,
    maxHp: cfg.hp,
    alive: true,
    phase: 0,      // 0..beamCycle; the beam is hot while phase < beamOn
    hitFlash: 0,
  };
}

export function createMine(x, y, rng = Math.random) {
  const cfg = ENEMY.mine;
  const a = rng() * Math.PI * 2;
  return {
    kind: 'mine',
    x, y,
    vx: Math.cos(a) * cfg.drift,
    vy: Math.sin(a) * cfg.drift,
    r: cfg.r,
    hp: cfg.hp,
    alive: true,
    wander: cfg.turn * (0.5 + rng() * 0.5),
    spin: 0,
  };
}

export function createPrisoner(tx, ty) {
  return {
    kind: 'prisoner',
    tx, ty,
    x: tx * TILE + TILE / 2,
    y: ty * TILE - PRISONER.h / 2,   // feet on the floor tile ty
    rescued: false,
    wave: 0,
  };
}

// ---------------------------------------------------------------------------
// deterministic placement: 4 prisoners, 2 turrets, 3 mines, none of them
// inside the start area around the landing pad.
// ---------------------------------------------------------------------------

function floorSpots(level) {
  const out = [];
  for (let ty = 2; ty < level.h - 1; ty++) {
    for (let tx = 2; tx < level.w - 1; tx++) {
      if (level.solid(tx, ty) && !level.solid(tx, ty - 1) && !level.solid(tx, ty - 2)) {
        out.push([tx, ty]);
      }
    }
  }
  return out;
}

function ceilingSpots(level) {
  const out = [];
  for (let ty = 2; ty < level.h - 2; ty++) {
    for (let tx = 2; tx < level.w - 1; tx++) {
      if (level.solid(tx, ty) && !level.solid(tx, ty + 1) && !level.solid(tx, ty + 2)) {
        out.push([tx, ty]);
      }
    }
  }
  return out;
}

function openSpots(level, clearance = 2) {
  const out = [];
  for (let ty = 3; ty < level.h - 3; ty++) {
    let run = 0;
    for (let tx = 2; tx < level.w - 2; tx++) {
      let clear = true;
      for (let dy = -clearance; dy <= clearance; dy++) {
        for (let dx = -clearance; dx <= clearance; dx++) {
          if (level.solid(tx + dx, ty + dy)) clear = false;
        }
      }
      if (clear) { run++; out.push([tx, ty, run]); } else { run = 0; }
    }
  }
  return out;
}

function farFromSpawn(level, tx, ty) {
  const sx = level.spawn.x / TILE;
  const sy = level.spawn.y / TILE;
  const d = Math.hypot(tx - sx, ty - sy);
  return d >= ENEMY.startSafeRadius / TILE;
}

function pickSpread(spots, want, taken, rng, minGap) {
  const chosen = [];
  const pool = spots.slice();
  // deterministic shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (const s of pool) {
    if (chosen.length >= want) break;
    const near = [...taken, ...chosen].some(
      (o) => Math.hypot(o[0] - s[0], o[1] - s[1]) < minGap,
    );
    if (near) continue;
    chosen.push(s);
  }
  return chosen;
}

export function placeRoster(level, seed = 0xfa22) {
  const rng = makeRng(seed);
  // FA-r3: every level names its own roster size; level 1 keeps the FA-r2
  // numbers from config, so nothing that existed before changes.
  const spec = level.roster || {
    prisoners: PRISONER.count,
    turrets: ENEMY.turret.count,
    mines: ENEMY.mine.count,
  };
  // nothing may be placed inside the fort: its interior is sealed until the
  // doors are blown, so a prisoner in there could never be rescued
  const safe = (s) =>
    farFromSpawn(level, s[0], s[1]) &&
    !(level.inFortTile && level.inFortTile(s[0], s[1]));

  const prisoners = pickSpread(
    floorSpots(level).filter(safe), spec.prisoners, [], rng, PRISONER.minGapTiles,
  ).map(([tx, ty]) => createPrisoner(tx, ty));

  const used = prisoners.map((p) => [p.tx, p.ty]);

  const ceiling = ceilingSpots(level).filter(safe);
  const floors = floorSpots(level).filter(safe);
  const turrets = [];
  const ceilPick = pickSpread(ceiling, 1, used, rng, 6);
  if (ceilPick.length) {
    turrets.push(createTurret(ceilPick[0][0], ceilPick[0][1], 'ceiling'));
    used.push(ceilPick[0]);
  }
  const need = spec.turrets - turrets.length;
  const floorPick = pickSpread(floors, need, used, rng, 10);
  for (const [tx, ty] of floorPick) {
    turrets.push(createTurret(tx, ty, 'floor'));
    used.push([tx, ty]);
  }

  const mines = openSpots(level, 2)
    .filter((s) => safe(s) && Math.hypot(s[2] - 1, 0) >= 0)
    .map((s) => [s[0], s[1]]);
  const minePicks = pickSpread(mines, spec.mines, used, rng, 12);
  const mineList = minePicks.map(([tx, ty]) =>
    createMine(tx * TILE + TILE / 2, ty * TILE + TILE / 2, rng));

  return { turrets, mines: mineList, prisoners };
}

// ---------------------------------------------------------------------------
// laser turret: 0.8 s hot inside a 2.5 s cycle, beam runs along the mount axis
// until it runs into rock.
// ---------------------------------------------------------------------------

export function stepTurret(t, dt) {
  if (!t.alive) return t;
  const cycle = ENEMY.turret.beamCycle;
  t.phase += dt;
  while (t.phase >= cycle) t.phase -= cycle;
  if (t.hitFlash > 0) t.hitFlash -= dt;
  return t;
}

export function beamActive(t) {
  return t.alive && t.phase < ENEMY.turret.beamOn;
}

export function beamDir(t) {
  return t.mount === 'ceiling' ? 1 : -1; // ceiling beams fire down, floor beams up
}

// returns { x0, x1, y0, y1 } in px, or null while the beam is cold
export function beamRect(t, level) {
  if (!beamActive(t)) return null;
  const cfg = ENEMY.turret;
  const dir = beamDir(t);
  const mouth = t.mount === 'ceiling' ? t.y + cfg.h / 2 : t.y - cfg.h / 2;
  const tx = Math.floor(t.x / TILE);
  const stepPx = 2;
  let end = mouth;
  for (let i = 0; i * stepPx <= cfg.beamRange; i++) {
    const yy = mouth + dir * (i * stepPx);
    if (level.solid(tx, Math.floor(yy / TILE))) break;
    end = yy;
  }
  return {
    x0: t.x - cfg.beamW / 2,
    x1: t.x + cfg.beamW / 2,
    y0: Math.min(mouth, end),
    y1: Math.max(mouth, end),
    dir,
    len: Math.abs(end - mouth),
  };
}

// ---------------------------------------------------------------------------
// self-propelled mine: slow drift, bounces off rock
// ---------------------------------------------------------------------------

function blockedAt(x, y, r, level) {
  const tx0 = Math.floor((x - r) / TILE);
  const tx1 = Math.floor((x + r) / TILE);
  const ty0 = Math.floor((y - r) / TILE);
  const ty1 = Math.floor((y + r) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (level.solid(tx, ty)) return true;
    }
  }
  return false;
}

export function stepMine(m, level, dt, rng = Math.random) {
  if (!m.alive) return m;
  const cfg = ENEMY.mine;

  m.wander -= dt;
  if (m.wander <= 0) {
    const a = rng() * Math.PI * 2;
    m.vx = Math.cos(a) * cfg.drift;
    m.vy = Math.sin(a) * cfg.drift;
    m.wander = cfg.turn * (0.6 + rng() * 0.8);
  }

  const nx = m.x + m.vx * dt;
  if (blockedAt(nx, m.y, m.r, level)) m.vx = -m.vx; else m.x = nx;
  const ny = m.y + m.vy * dt;
  if (blockedAt(m.x, ny, m.r, level)) m.vy = -m.vy; else m.y = ny;

  m.x = Math.min(level.pxW - m.r, Math.max(m.r, m.x));
  m.y = Math.min(level.pxH - m.r, Math.max(m.r, m.y));
  m.spin += dt * 2;
  return m;
}

// ---------------------------------------------------------------------------
// contact tests
// ---------------------------------------------------------------------------

function rectsOverlap(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

export function prisonerBox(p) {
  return {
    x0: p.x - PRISONER.w / 2,
    x1: p.x + PRISONER.w / 2,
    y0: p.y - PRISONER.h / 2,
    y1: p.y + PRISONER.h / 2,
  };
}

export function turretBox(t) {
  const cfg = ENEMY.turret;
  return { x0: t.x - cfg.w / 2, x1: t.x + cfg.w / 2, y0: t.y - cfg.h / 2, y1: t.y + cfg.h / 2 };
}

export function beamKillsCopter(c, t, level) {
  const r = beamRect(t, level);
  if (!r) return false;
  return rectsOverlap(box(c), r);
}

export function mineKillsCopter(c, m) {
  const cfg = ENEMY.mine;
  const b = box(c);
  const cx = Math.max(b.x0, Math.min(m.x, b.x1));
  const cy = Math.max(b.y0, Math.min(m.y, b.y1));
  return Math.hypot(m.x - cx, m.y - cy) <= cfg.killRadius;
}

export function turretKillsCopter(c, t) {
  return t.alive && rectsOverlap(box(c), turretBox(t));
}

// one pass over the roster; returns the crash reason or null
export function enemyContact(g, c) {
  for (const t of g.enemies.turrets) {
    if (!t.alive) continue;
    if (beamKillsCopter(c, t, g.level)) return 'beam';
    if (turretKillsCopter(c, t)) return 'turret';
  }
  for (const m of g.enemies.mines) {
    if (m.alive && mineKillsCopter(c, m)) return 'mine';
  }
  return null;
}

// ---------------------------------------------------------------------------
// rescue: slow contact (or a landing) on a prisoner
// ---------------------------------------------------------------------------

export function rescueContact(g, c) {
  const total = g.prisonersTotal || PRISONER.count; // FA-r3: level 2 holds five
  for (const p of g.enemies.prisoners) {
    if (p.rescued) continue;
    if (!rectsOverlap(box(c), prisonerBox(p))) continue;
    if (speed(c) > C.safeTouchSpeed) return false; // a fast bump is not a rescue
    p.rescued = true;
    g.rescued += 1;
    g.score += SCORE.prisoner;
    if (g.rescued >= total) {
      g.won = true;
      g.toast(`ALL PRISONERS RESCUED +${SCORE.prisoner}`);
    } else {
      g.toast(`RESCUED ${g.rescued}/${total} +${SCORE.prisoner}`);
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// weapons vs enemies: 4 rockets or 2 bombs per turret, 1 of either per mine
// ---------------------------------------------------------------------------

function hitRadius(e) {
  if (e.kind === 'mine') return e.r + ENEMY.mine.killRadius * 0.25;
  return Math.max(ENEMY.turret.w, ENEMY.turret.h) / 2;
}

function pointHitsEnemy(x, y, e) {
  if (e.kind === 'mine') return Math.hypot(x - e.x, y - e.y) <= hitRadius(e);
  const b = turretBox(e);
  return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
}

function weaponHitsEnemy(w, e) {
  // swept test: the interceptor covers ~7 px per 1/60 s step
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (pointHitsEnemy(w.px + (w.x - w.px) * t, w.py + (w.y - w.py) * t, e)) return true;
  }
  return false;
}

export function applyWeaponHit(w, e, g) {
  const cfg = e.kind === 'turret' ? ENEMY.turret : ENEMY.mine;
  e.hp -= w.kind === 'bomb' ? cfg.dmgBomb : cfg.dmgRocket;
  e.hitFlash = 0.12;
  if (e.hp > 0) return false;
  e.alive = false;
  g.score += cfg.score;
  g.toast(`${e.kind === 'turret' ? 'TURRET' : 'MINE'} DESTROYED +${cfg.score}`);
  return true;
}

// callback handed to stepWeapons(): true consumes the projectile
export function weaponHitsEnemyCB(g) {
  return (w) => {
    for (const e of [...g.enemies.turrets, ...g.enemies.mines]) {
      if (!e.alive) continue;
      if (weaponHitsEnemy(w, e)) {
        applyWeaponHit(w, e, g);
        return true;
      }
    }
    return false;
  };
}

// direct helpers used by the headless test (no projectile bookkeeping)
export function damageEnemy(e, weaponKind, g) {
  return applyWeaponHit({ kind: weaponKind }, e, g);
}

export function rosterCounts(roster) {
  return {
    turrets: roster.turrets.length,
    mines: roster.mines.length,
    prisoners: roster.prisoners.length,
  };
}
