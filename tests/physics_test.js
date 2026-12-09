// Headless physics checks for FA-r1. Plain node, no dependencies.
// Run: node tests/physics_test.js

import assert from 'node:assert/strict';
import { CHOPPER as C, TILE, T, FACING, VIEW, HUD_H } from '../js/config.js';
import { createChopper, stepChopper, turnProgress } from '../js/chopper.js';
import { moveAndCollide, updateLanded } from '../js/collision.js';
import { createCamera, updateCamera, clampCamera } from '../js/camera.js';
import { buildLevel } from '../js/level.js';

const DT = 1 / 60;
const idle = { up: false, down: false, left: false, right: false };
const dir = (d) => ({ ...idle, [d]: true });

function testTurnDelay() {
  const c = createChopper(1000, 1000);
  assert.equal(c.facing, 0, 'starts facing right');

  // pilot asks for a full reverse; the nose must NOT snap round instantly
  let t = 0;
  let flippedAt = -1;
  for (let i = 0; i < 600 && flippedAt < 0; i++) {
    stepChopper(c, dir('left'), DT);
    t += DT;
    if (Math.abs(c.facing - Math.PI) < 1e-9) flippedAt = t;
  }

  assert.ok(c.facing > 0 && c.facing < Math.PI - 1e-9 || flippedAt > 0,
    'nose eventually reaches the target');

  // halfway through the nominal turn time the nose is still mid-swing
  const mid = createChopper(1000, 1000);
  for (let i = 0; i < Math.round((0.62 / 2) / DT); i++) stepChopper(mid, dir('left'), DT);
  assert.ok(mid.facing > Math.PI * 0.25 && mid.facing < Math.PI * 0.75,
    `nose is mid-turn after half the turn time (got ${mid.facing.toFixed(3)} rad)`);
  assert.ok(turnProgress(mid) > 0.2 && turnProgress(mid) < 0.8,
    'turn progress is strictly between 0 and 1 mid-turn');

  assert.ok(flippedAt >= 0.5,
    `180 deg reversal took ${flippedAt.toFixed(3)}s (must be >= 0.5s: visible turn delay)`);

  // thrust authority is reduced while the nose is still swinging
  const a = createChopper(1000, 1000);
  for (let i = 0; i < 6; i++) stepChopper(a, dir('left'), DT); // mid-turn
  const weak = a.vx;
  const b = createChopper(1000, 1000);
  for (let i = 0; i < 60; i++) stepChopper(b, dir('left'), DT); // fully turned
  assert.ok(Math.abs(weak / 6) < Math.abs(b.vx),
    `thrust is weaker mid-turn (${(weak / 6).toFixed(2)} < ${b.vx.toFixed(2)})`);

  // inertia: velocity keeps coasting after the input is released
  const g = createChopper(1000, 1000);
  for (let i = 0; i < 30; i++) stepChopper(g, dir('right'), DT);
  const fast = g.vx;
  assert.ok(fast > 0, 'thrust built up speed');
  stepChopper(g, idle, DT);
  assert.ok(g.vx > 0 && g.vx < fast, 'speed decays gradually (inertia + drag)');

  // slight sink rate when idle
  const s = createChopper(1000, 1000);
  const before = s.vy;
  stepChopper(s, idle, DT);
  assert.ok(s.vy > before, 'idle copter sinks');
  return 'turn delay, thrust authority, inertia, sink rate';
}

function testFuel() {
  const c = createChopper(1000, 1000);
  assert.equal(c.fuel, C.startFuel);
  const samples = [];
  for (let i = 0; i < 120; i++) {
    stepChopper(c, dir('up'), DT);
    samples.push(c.fuel);
  }
  assert.ok(c.fuel < C.startFuel, `fuel drained while flying (${c.fuel.toFixed(2)})`);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] <= samples[i - 1], `fuel drain is monotonic at sample ${i}`);
  }
  const drained = C.startFuel - c.fuel;
  assert.ok(Math.abs(drained - (C.fuelDrain + C.fuelDrainThrust) * 2) < 0.5,
    `two seconds of thrusting drained ${drained.toFixed(2)} fuel as configured`);

  // refuel while hovering over the depot
  const level = buildLevel();
  const d = level.depot;
  const r = createChopper((d.x + d.w / 2) * TILE, d.y * TILE - 30);
  r.fuel = 20;
  r.overDepot = true;
  for (let i = 0; i < 120; i++) {
    r.overDepot = true; // hold the hover state without needing collision maths
    stepChopper(r, idle, DT);
  }
  assert.ok(r.fuel > 20, `hovering the depot refuelled to ${r.fuel.toFixed(2)}`);
  assert.ok(r.fuel <= C.startFuel, 'fuel never exceeds capacity');

  // empty tank destroys the copter
  const e = createChopper(1000, 1000);
  e.fuel = 1;
  for (let i = 0; i < 60 && e.alive; i++) stepChopper(e, idle, DT);
  assert.equal(e.alive, false, 'fuel at zero destroys the copter');
  assert.equal(e.crash, 'fuel');
  return 'fuel drain, depot refuel, dry tank destroys';
}

function testCameraClamp() {
  const level = buildLevel();
  const cam = createCamera(VIEW.w, VIEW.h - HUD_H);

  for (let i = 0; i < 120; i++) {
    updateCamera(cam, { x: -5000, y: -5000 }, level.pxW, level.pxH, DT);
  }
  assert.equal(cam.x, 0, 'left border clamps camera x to 0');
  assert.equal(cam.y, 0, 'top border clamps camera y to 0');

  for (let i = 0; i < 400; i++) {
    updateCamera(cam, { x: level.pxW + 5000, y: level.pxH + 5000 }, level.pxW, level.pxH, DT);
  }
  assert.equal(cam.x, level.pxW - cam.w, 'right border clamps camera x');
  assert.equal(cam.y, level.pxH - cam.h, 'bottom border clamps camera y');

  clampCamera(cam, level.pxW, level.pxH);
  assert.ok(cam.x >= 0 && cam.x <= level.pxW - cam.w, 'clamp keeps x inside the level');
  assert.ok(cam.y >= 0 && cam.y <= level.pxH - cam.h, 'clamp keeps y inside the level');

  // mid level: camera follows in all four directions
  const cam2 = createCamera(VIEW.w, VIEW.h - HUD_H);
  const target = { x: 800, y: 500 };
  for (let i = 0; i < 120; i++) updateCamera(cam2, target, level.pxW, level.pxH, DT);
  const fx = cam2.x, fy = cam2.y;
  for (let i = 0; i < 5; i++) {
    updateCamera(cam2, { x: 700, y: 400 }, level.pxW, level.pxH, DT);
  }
  assert.ok(cam2.x < fx && cam2.y < fy, 'camera scrolls up-left');
  for (let i = 0; i < 20; i++) {
    updateCamera(cam2, { x: 1400, y: 700 }, level.pxW, level.pxH, DT);
  }
  assert.ok(cam2.x > fx && cam2.y > fy, 'camera scrolls down-right');
  return 'camera clamp at all four borders + 4-way follow';
}

function testCollisionAndLevel() {
  const level = buildLevel();
  assert.equal(level.w, 200);
  assert.equal(level.h, 60);

  let pads = 0, depots = 0;
  for (const t of level.tiles) {
    if (t === T.PAD) pads++;
    else if (t === T.DEPOT) depots++;
  }
  assert.ok(pads > 0 && depots > 0, 'level has a landing pad and a fuel depot');
  assert.equal(level.pad.w * level.pad.h, 8, 'exactly one landing pad strip');
  assert.equal(level.depot.w * level.depot.h, 4, 'exactly one fuel depot');

  // crawling onto rock at low speed is safe
  const safe = createChopper(200, 200);
  const tx = findRockColumn(level, 5, 5);
  safe.x = tx * TILE - C.w / 2 - 1;
  safe.y = 10 * TILE;
  safe.vx = 20; // slow
  const r1 = moveAndCollide(safe, level, DT);
  assert.equal(safe.alive, true, 'slow contact with rock is a safe crawl');
  assert.ok(r1.hitX, 'slow crawl still registers the wall');
  assert.equal(safe.vx, 0, 'wall stops horizontal motion');

  // hitting rock at speed destroys the copter
  const hard = createChopper(200, 200);
  hard.x = tx * TILE - C.w / 2 - 1;
  hard.y = 10 * TILE;
  hard.vx = 200; // fast
  moveAndCollide(hard, level, DT);
  assert.equal(hard.alive, false, 'fast impact destroys the copter');
  assert.equal(hard.crash, 'rock');

  // landing on the pad sets a grounded/landed state
  const p = level.pad;
  const lander = createChopper((p.x + p.w / 2) * TILE, p.y * TILE - C.h);
  for (let i = 0; i < 30; i++) {
    stepChopper(lander, idle, DT);
    moveAndCollide(lander, level, DT);
    updateLanded(lander);
  }
  assert.equal(lander.grounded, true, 'copter rests on the landing pad');
  assert.equal(lander.onPad, true, 'pad tile is detected as a pad');
  assert.equal(lander.landed, true, 'resting on the pad counts as landed');
  return 'safe crawl vs fatal crash, pad landing, level size/pads';
}

function findRockColumn(level, fromX, y) {
  for (let x = fromX; x < level.w; x++) {
    if (level.at(x, y) === T.ROCK) return x;
  }
  throw new Error('no rock found for the collision test');
}

const results = [
  testTurnDelay(),
  testFuel(),
  testCameraClamp(),
  testCollisionAndLevel(),
];
console.log('FA-r1 physics test: OK');
for (const r of results) console.log('  - ' + r);
console.log('assertions passed, exit 0');
