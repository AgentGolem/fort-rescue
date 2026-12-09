// FA-r6 balance test: can a HUMAN actually fly to the fuel depot and back?
// Plain node, no browser, no dependencies. Run: node tests/r6_balance_test.js
//
// It drives the real exported game code (buildLevel + createChopper +
// stepChopper + overDepot, plus moveAndCollide/updateLanded), with the same
// import set physics_test.js uses, and flies the copter with a dumb bang-bang
// autopilot standing in for a human pilot: aim at the next radar-readable
// waypoint, tap thrust to brake when the stopping distance says so, keep
// horizontal speed under ~170 px/s. No position writes, no teleports - every
// px of progress comes out of stepChopper() and moveAndCollide().

import assert from 'node:assert/strict';
import { CHOPPER as C, TILE, T } from '../js/config.js';
import { createChopper, stepChopper, overDepot } from '../js/chopper.js';
import { moveAndCollide, updateLanded } from '../js/collision.js';
import { buildLevel } from '../js/level.js';

const DT = 1 / 60;
const V_CAP = 170;      // px/s horizontal: the pilot eases off the stick here
const MARGIN = 1;       // tiles of wall clearance the pilot leaves itself

// ---------------------------------------------------------------------------
// the bang-bang "pilot": two independent on/off loops with stopping distance
// ---------------------------------------------------------------------------
function brakeUp(c, tgt) {
  // y grows downwards. Thrusting up nets (thrustUp - gravity - sinkRate);
  // coasting nets (gravity + sinkRate) back down.
  const decUp = C.thrustUp - C.gravity - C.sinkRate;
  const decDown = C.gravity + C.sinkRate;
  if (c.vy > 0) return c.y + (c.vy * c.vy) / (2 * decUp) > tgt.y + 2;
  return c.y - (c.vy * c.vy) / (2 * decDown) > tgt.y + 2;
}

function steer(c, tgt) {
  const input = { up: false, down: false, left: false, right: false };
  input.up = brakeUp(c, tgt);

  const stop = (c.vx * c.vx) / (2 * C.thrustSide);
  let axis = null;
  if (c.vx > 0 && c.x + stop > tgt.x) axis = 'left';          // brake
  else if (c.vx < 0 && c.x - stop < tgt.x) axis = 'right';    // brake
  else if (tgt.x - c.x > 4 && c.vx < V_CAP) axis = 'right';   // push right
  else if (c.x - tgt.x > 4 && c.vx > -V_CAP) axis = 'left';   // push left
  if (axis) input[axis] = true;
  return input;
}

// one simulated frame, in exactly the order game.js updateChopper() does it
function frame(c, level, tgt) {
  c.overDepot = overDepot(c, level);
  stepChopper(c, steer(c, tgt), DT);
  moveAndCollide(c, level, DT);
  updateLanded(c);
}

function leg(c, level, tgt, maxSeconds) {
  let t = 0, maxVx = 0;
  while (t < maxSeconds) {
    frame(c, level, tgt);
    t += DT;
    maxVx = Math.max(maxVx, Math.abs(c.vx));
    assert.equal(c.crash, null,
      `pilot crashed (${c.crash}) at x=${c.x.toFixed(0)} y=${c.y.toFixed(0)} after ${t.toFixed(1)}s`);
    if (Math.hypot(c.x - tgt.x, c.y - tgt.y) < 30) break;
  }
  return { reached: Math.hypot(c.x - tgt.x, c.y - tgt.y) < 30, t, maxVx };
}

function fly(c, level, route, maxSeconds, label) {
  let total = 0, peak = 0;
  for (const wp of route) {
    const r = leg(c, level, wp, maxSeconds);
    assert.ok(r.reached,
      `${label}: waypoint x=${wp.x} y=${wp.y} reached (ended at x=${c.x.toFixed(0)} y=${c.y.toFixed(0)})`);
    total += r.t;
    peak = Math.max(peak, r.maxVx);
  }
  return { t: total, maxVx: peak };
}

// ---------------------------------------------------------------------------
// read the route off the level the way a player reads the navatron radar:
// wide open galleries stacked top to bottom, joined by vertical connectors
// ---------------------------------------------------------------------------
function openRuns(level, y) {
  const runs = [];
  let s = null;
  for (let x = 0; x < level.w; x++) {
    const open = level.at(x, y) === T.EMPTY;
    if (open && s === null) s = x;
    if (!open && s !== null) { runs.push([s, x - 1]); s = null; }
  }
  if (s !== null) runs.push([s, level.w - 1]);
  return runs;
}

function widestRun(level, y) {
  return openRuns(level, y).reduce((a, b) => (a && a[1] - a[0] >= b[1] - b[0] ? a : b), null);
}

const level = buildLevel();
const pad = level.pad, depot = level.depot;

// bands = rows whose widest open run spans the whole cavern (the galleries)
const bands = [];
for (let y = 1; y < level.h; y++) {
  const run = widestRun(level, y);
  if (run && run[1] - run[0] > level.w * 0.7) bands.push(y);
}
// group consecutive rows into gallery bands, keep the band centre rows
const bandRows = [];
for (let i = 0; i < bands.length; i++) {
  let j = i;
  while (j + 1 < bands.length && bands[j + 1] === bands[j] + 1) j++;
  bandRows.push(Math.floor((bands[i] + bands[j]) / 2));
  i = j;
}

// connectors = columns with MARGIN tiles of clearance through every row of a
// gap between two neighbouring bands; pick the one nearest where we already are
function connector(level, y0, y1, nearX) {
  const good = [];
  for (let x = 2; x < level.w - 2; x++) {
    let ok = true;
    for (let ty = y0; ty <= y1 && ok; ty++) {
      for (let tx = x - MARGIN; tx <= x + MARGIN; tx++) {
        if (level.at(tx, ty) !== T.EMPTY) { ok = false; break; }
      }
    }
    if (ok) good.push(x);
  }
  if (!good.length) return null;
  return good.reduce((a, b) => (Math.abs(a - nearX) <= Math.abs(b - nearX) ? a : b));
}

const bandOf = (y) => bandRows.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));

// hover point: two tiles across the depot, four tiles above its top face
const hover = { x: (depot.x + 2) * TILE, y: depot.y * TILE - 4 * TILE };

// route outward: down through one connector per gap, then along the depot gallery
function routeDown(fromY, toY, nearX) {
  const out = [];
  let y = bandOf(fromY), x = nearX;
  while (y !== bandOf(toY)) {
    const next = bandRows[bandRows.indexOf(y) + 1];
    const cx = connector(level, y + 1, next - 1, x);
    assert.ok(cx !== null, `a shaft connects gallery row ${y} to row ${next}`);
    out.push({ x: cx * TILE + TILE / 2, y: y * TILE + TILE / 2 });   // line up in the gallery
    out.push({ x: cx * TILE + TILE / 2, y: next * TILE + TILE / 2 }); // drop through the shaft
    y = next; x = cx;
  }
  return out;
}
function routeUp(fromY, toY, nearX) {
  const out = [];
  let y = bandOf(fromY), x = nearX;
  while (y !== bandOf(toY)) {
    const prev = bandRows[bandRows.indexOf(y) - 1];
    const cx = connector(level, prev + 1, y - 1, x);
    assert.ok(cx !== null, `a shaft connects gallery row ${y} to row ${prev}`);
    out.push({ x: cx * TILE + TILE / 2, y: y * TILE + TILE / 2 });
    out.push({ x: cx * TILE + TILE / 2, y: prev * TILE + TILE / 2 });
    y = prev; x = cx;
  }
  return out;
}

const spawnBand = bandOf(level.spawn.y / TILE);
const depotBand = bandOf(hover.y / TILE);

const c = createChopper(level.spawn.x, level.spawn.y);
assert.equal(c.fuel, C.startFuel, 'copter starts with a full tank');

// ---- 1) outward flight: galleries -> shaft -> depot gallery -> over the depot
const down = routeDown(level.spawn.y / TILE, hover.y / TILE, level.spawn.x / TILE);
const route = [...down, hover];
const out = fly(c, level, route, 40, 'outward');
assert.ok(out.maxVx < V_CAP + 25,
  `the pilot flew with a human horizontal speed cap (peak ${out.maxVx.toFixed(0)} px/s)`);

assert.ok(c.overDepot, 'copter is in the overDepot zone above the fuel depot');
assert.equal(c.crash, null, 'no crash on the outward leg');
assert.ok(c.fuel > 5, `arrived over the depot with ${c.fuel.toFixed(1)} fuel (must be > 5)`);
const arrivalFuel = c.fuel;

// ---- 2) hover over the depot and refuel back to a full tank
let refuelSeconds = 0;
while (c.fuel < C.startFuel && refuelSeconds < 12) {
  frame(c, level, hover);
  refuelSeconds += DT;
  assert.equal(c.crash, null, 'no crash while refuelling');
  assert.ok(c.overDepot, 'stayed over the depot while refuelling');
}
assert.ok(c.fuel >= C.startFuel,
  `refuelled from ${arrivalFuel.toFixed(1)} back to ${c.fuel.toFixed(1)} (capacity ${C.startFuel})`);
assert.ok(refuelSeconds < 12, `refuel took ${refuelSeconds.toFixed(2)}s (must be < 12s)`);

// ---- 3) fly home and land on the pad
const padX = (pad.x + pad.w / 2) * TILE;
const land = { x: padX, y: spawnBand * TILE + TILE / 2 };
const up = routeUp(hover.y / TILE, spawnBand, c.x / TILE);
const home = fly(c, level, [...up, land], 40, 'return');
assert.equal(c.crash, null, 'no crash on the return leg');

// landing: bleed off onto the pad tiles and cut the throttle
const touchdown = { x: padX, y: pad.y * TILE - C.h / 2 };
let landT = 0;
while (!c.landed && landT < 15) {
  frame(c, level, touchdown);
  landT += DT;
  assert.equal(c.crash, null, `pilot crashed (${c.crash}) on final approach at x=${c.x.toFixed(0)} y=${c.y.toFixed(0)}`);
}
assert.ok(c.onPad && c.landed,
  `landed on the pad at x=${c.x.toFixed(0)} y=${c.y.toFixed(0)} (onPad=${c.onPad}, landed=${c.landed})`);
const landingFuel = c.fuel;
assert.ok(landingFuel > 10, `landed with ${landingFuel.toFixed(1)} fuel (must be > 10)`);

// ---- 4) the FA-r6 numbers themselves
assert.equal(C.startFuel, 130, 'startFuel is 130');
assert.equal(C.fuelDrain, 3.0, 'fuelDrain is 3.0');
assert.equal(C.fuelDrainThrust, 1.5, 'fuelDrainThrust is 1.5');
assert.equal(C.refuelRate, 30, 'refuelRate is 30');

const oneWay = Math.abs(hover.x - level.spawn.x);
console.log(`route: spawn x=${level.spawn.x} -> depot hover x=${hover.x} (${oneWay} px each way), galleries ${bandRows.join('/')} px, ${route.length} waypoints out, ${up.length + 2} back`);
console.log(`flight: outward ${out.t.toFixed(1)}s peak ${out.maxVx.toFixed(0)} px/s | refuel ${refuelSeconds.toFixed(2)}s | return ${home.t.toFixed(1)}s + ${landT.toFixed(1)}s landing peak ${home.maxVx.toFixed(0)} px/s`);
console.log(`FA-r6 balance test: OK | outward fuel on arrival ${arrivalFuel.toFixed(1)} | refuel seconds ${refuelSeconds.toFixed(2)} | return fuel on landing ${landingFuel.toFixed(1)} | round trip ${(out.t + refuelSeconds + home.t + landT).toFixed(1)}s`);
