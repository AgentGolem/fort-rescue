// FA-r1 tuning constants. Everything gameplay related lives here so the
// physics test can reason about one single source of truth.

export const TILE = 16;
export const LEVEL_W = 200; // tiles
export const LEVEL_H = 60;  // tiles
export const HUD_H = 34;    // px reserved for the HUD strip

export const T = {
  EMPTY: 0,
  ROCK: 1,
  PAD: 2,     // landing pad tile (solid, but safe to touch down on)
  DEPOT: 3,   // fuel depot tile (solid, refuels while hovering above)
};

export const VIEW = { w: 800, h: 480 };

export const CHOPPER = {
  w: 26,
  h: 14,
  thrustUp: 330,      // px/s^2
  thrustDown: 260,
  thrustSide: 235,
  gravity: 96,        // sink rate while not thrusting up
  sinkRate: 26,       // slight extra drift downwards when idle
  dragX: 0.72,        // per second, exponential damping
  dragY: 0.55,
  maxVX: 195,
  maxVY: 210,
  // signature mechanic: the nose needs time to swing around
  turnRate: Math.PI / 0.62, // rad/s -> ~0.62 s for a full 180 flip
  maxLives: 3,
  startFuel: 100,
  fuelDrain: 4.6,     // per second while airborne
  fuelDrainThrust: 2.4, // extra per second while thrusting
  refuelRate: 26,     // per second while over the depot
  safeTouchSpeed: 78, // px/s: at or below this, touching rock is a safe crawl
};

export const WEAPONS = {
  interceptor: { speed: 430, life: 1.1, dmg: 1, cool: 0.22 },
  bomb: { speed: 95, accel: 210, life: 2.6, dmg: 3, cool: 0.42 },
};

// facing modes: 'sideways' fires the horizontal interceptor,
// 'front' drops the plasma bomb straight down
export const FACING = { SIDEWAYS: 'sideways', FRONT: 'front' };
