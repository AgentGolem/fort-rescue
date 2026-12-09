// Rocket-copter physics. Pure data + math, no DOM, so the headless test can
// drive it directly. Input is a plain object:
//   { up, down, left, right } booleans
// State is mutated in place by stepChopper().

import { CHOPPER as C, FACING, AIM, TILE } from './config.js';

export function createChopper(x, y) {
  return {
    x, y,                 // px, centre of the hull
    vx: 0, vy: 0,
    facing: 0,            // rad, 0 = nose right, Math.PI = nose left
    facingTarget: 0,      // where the nose is trying to point
    view: FACING.RIGHT,   // FA-r7: derived from flight state every frame
    noseDir: FACING.RIGHT, // nose side the view was last following
    viewTurnT: 0,         // s left of the "just flipped the nose" FRONT window
    fuel: C.startFuel,
    alive: true,
    landed: false,
    grounded: false,      // resting on something (rock or pad)
    onPad: false,
    overDepot: false,
    rotor: 0,
    crash: null,          // 'rock' | 'fuel' | 'border' once destroyed
    cooldown: 0,
  };
}

// ---- FA-r7: the aiming view is derived, never switched by hand -----------
// Which way the chopper is aiming at this very frame: FACING.LEFT, FACING.FRONT
// or FACING.RIGHT. FRONT is the signature "looking toward the player" state:
// it holds while the horizontal velocity opposes the nose (the copter is
// flying backwards / braking through a turn), and for AIM.frontWindow seconds
// after the nose actually flipped round.
export function noseDir(c) {
  return Math.cos(c.facing) >= 0 ? FACING.RIGHT : FACING.LEFT;
}

export function updateView(c, dt = 0) {
  const nose = noseDir(c);
  if (c.noseDir !== nose) {
    c.noseDir = nose;
    c.viewTurnT = AIM.frontWindow;   // edge: the nose just swung past sideways
  } else if (c.viewTurnT > 0) {
    c.viewTurnT = Math.max(0, c.viewTurnT - dt);
  }
  const backwards = nose === FACING.RIGHT ? c.vx < -AIM.slip : c.vx > AIM.slip;
  c.view = backwards || c.viewTurnT > 0 ? FACING.FRONT : nose;
  return c.view;
}

export function turnProgress(c) {
  // 0 = nose exactly where the pilot wants it, 1 = full 180 deg away
  const d = Math.abs(normalizeAngle(c.facingTarget - c.facing));
  return d / Math.PI;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function stepChopper(c, input, dt) {
  if (!c.alive) return c;

  // ---- facing: the nose only swings around at turnRate rad/s.
  // Pressing the opposite horizontal direction re-aims the nose, but the
  // actual nose angle lags behind: that lag IS the game's signature mechanic.
  if (input.right && !input.left) c.facingTarget = 0;
  else if (input.left && !input.right) c.facingTarget = Math.PI;

  const err = normalizeAngle(c.facingTarget - c.facing);
  const maxStep = C.turnRate * dt;
  if (Math.abs(err) <= maxStep) {
    c.facing = c.facingTarget;
  } else {
    c.facing += Math.sign(err) * maxStep;
  }

  // FA-r7: the view follows the flight state every single frame
  updateView(c, dt);

  // thrust authority drops off while the nose is still swinging round
  const authority = Math.max(0, Math.cos(normalizeAngle(c.facingTarget - c.facing)));

  const thrustingUp = !!input.up;
  if (thrustingUp) {
    c.vy -= C.thrustUp * dt;
  } else {
    c.vy += (C.gravity + (c.grounded ? 0 : C.sinkRate)) * dt;
  }
  if (input.down) c.vy += C.thrustDown * dt;

  if (input.right && !input.left) c.vx += C.thrustSide * authority * dt;
  if (input.left && !input.right) c.vx -= C.thrustSide * authority * dt;

  // inertia / damping
  const damp = (k) => Math.exp(-k * dt);
  c.vx *= damp(C.dragX);
  c.vy *= damp(C.dragY);

  c.vx = clamp(c.vx, -C.maxVX, C.maxVX);
  c.vy = clamp(c.vy, -C.maxVY, C.maxVY);

  // ---- fuel: drains while flying, refills while hovering over the depot
  if (!c.landed) {
    const drain = C.fuelDrain + (thrustingUp || input.down || input.left || input.right ? C.fuelDrainThrust : 0);
    c.fuel -= drain * dt;
  }
  if (c.overDepot && !c.landed) {
    c.fuel += C.refuelRate * dt;
  }
  c.fuel = clamp(c.fuel, 0, C.startFuel);
  if (c.fuel <= 0) {
    c.fuel = 0;
    destroy(c, 'fuel');
    return c;
  }

  c.rotor += dt * (thrustingUp ? 34 : 16);
  if (c.cooldown > 0) c.cooldown -= dt;
  return c;
}

export function destroy(c, reason) {
  c.alive = false;
  c.crash = reason;
}

export function speed(c) {
  return Math.hypot(c.vx, c.vy);
}

// hovering in the column above the depot (its tile span plus a small margin)
export function overDepot(c, level) {
  const d = level.depot;
  const left = d.x * TILE - 10;
  const right = (d.x + d.w) * TILE + 10;
  const top = d.y * TILE;
  return c.x > left && c.x < right && c.y < top && c.y > top - 10 * TILE;
}

export function box(c) {
  return {
    x0: c.x - C.w / 2,
    x1: c.x + C.w / 2,
    y0: c.y - C.h / 2,
    y1: c.y + C.h / 2,
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
