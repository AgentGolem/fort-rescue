// FA-r3: the fort. A fortified block built into the cavern, two big doors that
// stay invulnerable until every prisoner of the level is rescued, and the
// doomsday device behind them. Pure data + math (no DOM) so the headless r3
// test can drive the exact damage bookkeeping.

import { TILE, T, FORT, FORT_STATE, PALETTE as P } from './config.js';

// ---------------------------------------------------------------------------
// construction: paint the plating over the finished cavern, carve the interior
// ---------------------------------------------------------------------------

export function paintFort(level, spec) {
  const { x0, y0, x1, y1, wall } = spec;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const inner =
        tx >= x0 + wall && tx <= x1 - wall && ty >= y0 + wall && ty <= y1 - wall;
      level.set(tx, ty, inner ? T.EMPTY : T.FORT);
    }
  }
  for (const d of spec.doors) {
    for (let ty = d.y; ty < d.y + d.h; ty++) {
      for (let tx = d.x; tx < d.x + d.w; tx++) level.set(tx, ty, T.DOOR);
    }
  }
}

export function buildFort(level, spec) {
  paintFort(level, spec);

  const doors = spec.doors.map((d, i) => ({
    id: i,
    kind: 'door',
    tx: d.x, ty: d.y, tw: d.w, th: d.h,
    x: (d.x + d.w / 2) * TILE,
    y: (d.y + d.h / 2) * TILE,
    hp: FORT.doorHp,
    maxHp: FORT.doorHp,
    open: false,
    hitFlash: 0,
  }));

  const dev = spec.device;
  const device = {
    kind: 'device',
    tx: dev.x, ty: dev.y,
    tw: dev.w || FORT.deviceW,
    th: dev.h || FORT.deviceH,
    x: (dev.x + (dev.w || FORT.deviceW) / 2) * TILE,
    y: (dev.y + (dev.h || FORT.deviceH) / 2) * TILE,
    hp: FORT.deviceHp,
    maxHp: FORT.deviceHp,
    destroyed: false,
    hitFlash: 0,
    pulse: 0,
  };

  return { spec, doors, device };
}

// ---------------------------------------------------------------------------
// geometry helpers (px boxes)
// ---------------------------------------------------------------------------

export function doorBox(d) {
  return {
    x0: d.tx * TILE,
    x1: (d.tx + d.tw) * TILE,
    y0: d.ty * TILE,
    y1: (d.ty + d.th) * TILE,
  };
}

export function deviceBox(v) {
  return {
    x0: v.tx * TILE,
    x1: (v.tx + v.tw) * TILE,
    y0: v.ty * TILE,
    y1: (v.ty + v.th) * TILE,
  };
}

export function fortContains(fort, tx, ty) {
  const s = fort.spec;
  return tx >= s.x0 && tx <= s.x1 && ty >= s.y0 && ty <= s.y1;
}

// ---------------------------------------------------------------------------
// the gate: doors are invulnerable while prisoners are still inside the cavern
// ---------------------------------------------------------------------------

export function doorsUnlocked(g) {
  return g.rescued >= g.prisonersTotal;
}

export function clearDoorTiles(level, d) {
  for (let ty = d.ty; ty < d.ty + d.th; ty++) {
    for (let tx = d.tx; tx < d.tx + d.tw; tx++) {
      if (level.at(tx, ty) === T.DOOR) level.set(tx, ty, T.EMPTY);
    }
  }
}

// returns true when the door actually took damage
export function damageDoor(g, d, weaponKind) {
  if (d.open) return false;
  const cfg = weaponKind === 'bomb' ? FORT.doorDmgBomb : FORT.doorDmgRocket;
  if (!doorsUnlocked(g) || cfg <= 0) {
    addSpark(g, d.x, d.y, weaponKind === 'bomb' ? P.shotBomb : P.shotRocket);
    if (!doorsUnlocked(g) && g.toast) g.toast('FORT LOCKED - RESCUE THE PRISONERS');
    return false;
  }
  d.hp -= cfg;
  d.hitFlash = 0.16;
  addSpark(g, d.x, d.y, P.spark);
  if (d.hp > 0) {
    if (g.toast) g.toast(`DOOR ${d.maxHp - d.hp}/${d.maxHp} BOMBS`);
    return true;
  }
  d.hp = 0;
  d.open = true;
  clearDoorTiles(g.level, d);
  if (g.toast) g.toast('FORT DOOR BLOWN');
  return true;
}

// device hp is in half-bomb units: 6 bombs or 12 rockets
export function damageDevice(g, v, weaponKind) {
  if (v.destroyed) return false;
  const cfg = weaponKind === 'bomb' ? FORT.deviceDmgBomb : FORT.deviceDmgRocket;
  if (cfg <= 0) {
    addSpark(g, v.x, v.y, P.shotRocket);
    return false;
  }
  v.hp -= cfg;
  v.hitFlash = 0.16;
  addSpark(g, v.x, v.y, P.spark);
  if (v.hp > 0) {
    if (g.toast) g.toast(`DEVICE ${Math.ceil(v.hp / 2)}/${Math.ceil(v.maxHp / 2)} BOMBS`);
    return true;
  }
  v.hp = 0;
  v.destroyed = true;
  if (g.toast) g.toast('DOOMSDAY DEVICE DESTROYED');
  return true;
}

// ---------------------------------------------------------------------------
// weapons vs fort: asked before the terrain test, like the roster callback
// ---------------------------------------------------------------------------

function pointInBox(x, y, b) {
  return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
}

function sweptHit(w, b) {
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (pointInBox(w.px + (w.x - w.px) * t, w.py + (w.y - w.py) * t, b)) return true;
  }
  return false;
}

export function fortWeaponHit(fort, w, g) {
  if (!fort) return false;
  for (const d of fort.doors) {
    if (d.open) continue;
    if (sweptHit(w, doorBox(d))) {
      damageDoor(g, d, w.kind);
      return true; // the shot is spent either way: locked doors just shrug it off
    }
  }
  const v = fort.device;
  if (!v.destroyed && sweptHit(w, deviceBox(v))) {
    damageDevice(g, v, w.kind);
    return true;
  }
  return false;
}

export function fortWeaponHitCB(g) {
  return (w) => fortWeaponHit(g.level.fort, w, g);
}

// ---------------------------------------------------------------------------
// HUD status + spark effects
// ---------------------------------------------------------------------------

// LOCKED while the doors are still shut (which includes "prisoners missing"),
// OPEN as soon as a door is blown, BOOM after the device is gone.
export function fortStatus(g) {
  const fort = g.level.fort;
  if (!fort) return FORT_STATE.LOCKED;
  if (fort.device.destroyed) return FORT_STATE.BOOM;
  if (fort.doors.some((d) => d.open)) return FORT_STATE.OPEN;
  return FORT_STATE.LOCKED;
}

export function doorsBlown(fort) {
  return fort.doors.some((d) => d.open);
}

export function addSpark(g, x, y, color = P.spark) {
  if (!g.fx) g.fx = [];
  g.fx.push({ x, y, t: 0.28, color });
  if (g.fx.length > 60) g.fx.shift();
}

export function stepFx(g, dt) {
  if (!g.fx || !g.fx.length) return g.fx || [];
  for (const s of g.fx) s.t -= dt;
  g.fx = g.fx.filter((s) => s.t > 0);
  return g.fx;
}
