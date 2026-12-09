// Tile collision: axis separated so the copter can slide along walls.
// A hit at speed destroys the copter; crawling onto rock at low speed is safe.

import { TILE, T, CHOPPER as C } from './config.js';
import { box, destroy } from './chopper.js';

const EPS = 1e-3;

export function moveAndCollide(c, level, dt) {
  const b = box(c);
  const res = { hitX: false, hitY: false, impact: 0, support: T.EMPTY, moved: false };

  // ---- X axis
  let dx = c.vx * dt;
  if (dx !== 0) {
    c.x += dx;
    const nb = box(c);
    const ty0 = Math.floor(nb.y0 / TILE);
    const ty1 = Math.floor((nb.y1 - EPS) / TILE);
    if (dx > 0) {
      const tx = Math.floor((nb.x1 + EPS) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) {
        if (level.solid(tx, ty)) {
          c.x = tx * TILE - C.w / 2;
          res.hitX = true;
          break;
        }
      }
    } else {
      const tx = Math.floor((nb.x0 - EPS) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) {
        if (level.solid(tx, ty)) {
          c.x = (tx + 1) * TILE + C.w / 2;
          res.hitX = true;
          break;
        }
      }
    }
    if (res.hitX) res.impact = Math.max(res.impact, Math.abs(c.vx));
  }

  // ---- Y axis
  let dy = c.vy * dt;
  if (dy !== 0) {
    c.y += dy;
    const nb = box(c);
    const tx0 = Math.floor(nb.x0 / TILE);
    const tx1 = Math.floor((nb.x1 - EPS) / TILE);
    if (dy > 0) {
      const ty = Math.floor((nb.y1 + EPS) / TILE);
      for (let tx = tx0; tx <= tx1; tx++) {
        if (level.solid(tx, ty)) {
          c.y = ty * TILE - C.h / 2;
          res.hitY = true;
          res.support = level.at(tx, ty);
          break;
        }
      }
    } else {
      const ty = Math.floor((nb.y0 - EPS) / TILE);
      for (let tx = tx0; tx <= tx1; tx++) {
        if (level.solid(tx, ty)) {
          c.y = (ty + 1) * TILE + C.h / 2;
          res.hitY = true;
          res.support = level.at(tx, ty);
          break;
        }
      }
    }
    if (res.hitY) res.impact = Math.max(res.impact, Math.abs(c.vy));
  }

  c.grounded = false;
  c.onPad = false;
  if (res.hitY && res.support !== T.EMPTY) {
    c.grounded = true;
    c.onPad = res.support === T.PAD;
  }

  // touching rock or fort plating: fast = destroyed, slow = safe crawl
  const hitSolid =
    (res.hitX && touchesHazard(c, level)) || (res.hitY && isHazard(res.support));
  if (hitSolid && res.impact > C.safeTouchSpeed) {
    destroy(c, 'rock');
  }

  // kill the velocity components we ran into
  if (res.hitX) c.vx = 0;
  if (res.hitY) c.vy = 0;

  // level border clamp (also fatal at speed)
  const bw = C.w / 2, bh = C.h / 2;
  let outOfBounds = false;
  if (c.x < bw) { c.x = bw; c.vx = 0; outOfBounds = true; }
  if (c.x > level.pxW - bw) { c.x = level.pxW - bw; c.vx = 0; outOfBounds = true; }
  if (c.y < bh) { c.y = bh; c.vy = 0; outOfBounds = true; }
  if (c.y > level.pxH - bh) { c.y = level.pxH - bh; c.vy = 0; outOfBounds = true; }
  if (outOfBounds && res.impact > C.safeTouchSpeed && c.alive) destroy(c, 'border');

  res.moved = dx !== 0 || dy !== 0;
  return res;
}

// rock, fort plating and big fort doors all cut a fast copter down
function isHazard(t) {
  return t === T.ROCK || t === T.FORT || t === T.DOOR;
}

function touchesHazard(c, level) {
  const b = box(c);
  const tx0 = Math.floor(b.x0 / TILE);
  const tx1 = Math.floor((b.x1 - 1) / TILE);
  const ty0 = Math.floor(b.y0 / TILE);
  const ty1 = Math.floor((b.y1 - 1) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (isHazard(level.at(tx, ty))) return true;
    }
  }
  return false;
}

// resting state: landed on the pad (or on any rock floor) with little speed
export function updateLanded(c) {
  c.landed = c.grounded && Math.hypot(c.vx, c.vy) < 12;
  return c.landed;
}
