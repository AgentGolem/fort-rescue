// Entry point: canvas setup, fixed timestep loop, input wiring.

import { VIEW } from './config.js';
import { createGame, updateGame, drawGame } from './game.js';
import { createInput } from './input.js';
import { createBoot, fitGame, watchViewport } from './boot.js';
import { installMuteKey } from './audio.js';

// FA-r5: the page title is kept in sync with index.html <title>
document.title = 'Fort Rescue - retro cavern remake';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');

const game = createGame();
const wrap = document.getElementById('wrap');
const input = createInput(wrap);

// FA-r4: tap-to-start card, fullscreen on the first gesture, touch hardening
createBoot({ wrap, canvas });

// FA-r9: #game always fills the viewport as the largest 800:480 CSS box -
// resize / orientation listeners re-fit it. The logical resolution in
// config.js (VIEW.w / VIEW.h = 800x480) is never changed.
fitGame(canvas, wrap);
watchViewport(canvas, wrap);

// FA-r5: M mutes / unmutes the master gain (state lives in localStorage)
installMuteKey(window);

const STEP = 1 / 60;
let acc = 0;
let last = performance.now();

function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25; // tab was in the background
  acc += dt;

  while (acc >= STEP) {
    updateGame(game, input.snapshot(), STEP);
    acc -= STEP;
  }

  drawGame(ctx, game);
  // FA-r7: the touch view indicator mirrors the derived view (L / DOWN / R)
  input.setView(game.chopper.view);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
