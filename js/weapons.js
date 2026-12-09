// Weapons. FA-r7: everything spawns from the CENTRE of the hull. The derived
// VIEW (js/chopper.js updateView) picks the shot: LEFT / RIGHT fires the fast,
// weak horizontal interceptor along the nose, FRONT drops the slow, heavy
// plasma bomb straight down with no sideways speed inherited at all.

import { WEAPONS, TILE, T, FACING, CHOPPER as C } from './config.js';
import { noseDir } from './chopper.js';

export function createWeaponStore() {
  return { list: [], nextId: 1 };
}

export function fire(store, c, level) {
  if (!c.alive || c.cooldown > 0) return null;

  let w;
  const view = c.view || noseDir(c);
  if (view === FACING.FRONT) {
    const s = WEAPONS.bomb;
    w = {
      kind: 'bomb',
      x: c.x,
      y: c.y + C.h / 2 + 2,
      vx: 0,
      vy: s.speed,
      life: s.life,
      dmg: s.dmg,
    };
    c.cooldown = s.cool;
  } else {
    const s = WEAPONS.interceptor;
    const dir = view === FACING.LEFT ? -1 : 1;
    w = {
      kind: 'interceptor',
      x: c.x,
      y: c.y,
      vx: dir * s.speed,
      vy: 0,
      life: s.life,
      dmg: s.dmg,
    };
    c.cooldown = s.cool;
  }
  w.id = store.nextId++;
  store.list.push(w);
  return w;
}

// hitEntity(w), when supplied, is asked BEFORE the terrain test so a bomb can
// kill a turret that sits on the floor instead of just cratering the rock.
export function stepWeapons(store, level, dt, hitEntity = null) {
  const alive = [];
  for (const w of store.list) {
    w.life -= dt;
    if (w.kind === 'bomb') w.vy = Math.min(w.vy + WEAPONS.bomb.accel * dt, 340);
    w.px = w.x;  // previous position, for swept enemy hit tests
    w.py = w.y;
    w.x += w.vx * dt;
    w.y += w.vy * dt;

    if (w.life <= 0) continue;
    if (hitEntity && hitEntity(w)) continue; // consumed by an enemy
    const tx = Math.floor(w.x / TILE);
    const ty = Math.floor(w.y / TILE);
    const hit = level.solid(tx, ty);
    if (hit) {
      if (w.kind === 'bomb') crater(level, tx, ty, 2); // strong
      continue;                                        // interceptor: vanishes
    }
    if (w.x < 0 || w.y < 0 || w.x > level.pxW || w.y > level.pxH) continue;
    alive.push(w);
  }
  store.list = alive;
  return store.list;
}

// plasma bomb punches a small hole in the rock
function crater(level, cx, cy, r) {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x <= 0 || y <= 0 || x >= level.w - 1 || y >= level.h - 1) continue;
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r && level.at(x, y) === T.ROCK) level.set(x, y, T.EMPTY);
    }
  }
}
