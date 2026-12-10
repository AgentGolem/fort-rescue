// Input: keyboard (WASD + arrows move, F or SPACE fires) plus an on-screen
// d-pad + fire button that is only shown on touch devices. FA-r7: there is no
// aiming key and no aiming button any more - the view (left / front / right)
// is derived from the flight state, and touch only gets a small
// non-interactive indicator of what that view currently is.

import { AIM } from './config.js';

const KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(target) {
  const state = {
    up: false, down: false, left: false, right: false,
    fire: false, restart: false,
  };

  const setKey = (code, down) => {
    const action = KEYS[code];
    if (action) state[action] = down;
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (KEYS[e.code]) { setKey(e.code, true); e.preventDefault(); return; }
    if (e.code === 'KeyF' || e.code === 'Space') { state.fire = true; e.preventDefault(); return; }
    // FA-r3: ENTER restarts the run from the win / game over screens
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      state.restart = true;
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (KEYS[e.code]) setKey(e.code, false);
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(state)) state[k] = false;
  });

  // per-frame snapshot with edge triggered fire
  const snapshot = () => {
    const s = {
      up: state.up, down: state.down, left: state.left, right: state.right,
      fire: state.fire, restart: state.restart,
    };
    state.fire = false;
    state.restart = false;
    return s;
  };

  // ---- touch controls: d-pad + fire, plus the read-only view indicator
  const isTouch =
    'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;

  const pad = document.createElement('div');
  pad.id = 'touch';
  pad.hidden = !isTouch;
  pad.innerHTML = `
    <div class="dpad">
      <button class="t up" data-dir="up" aria-label="up">&#9650;</button>
      <button class="t left" data-dir="left" aria-label="left">&#9664;</button>
      <button class="t right" data-dir="right" aria-label="right">&#9654;</button>
      <button class="t down" data-dir="down" aria-label="down">&#9660;</button>
    </div>
    <button class="t fire" data-act="fire" aria-label="fire">&#9679;</button>
    <div class="view" id="touch-view" aria-hidden="true">AIM R</div>`;
  target.appendChild(pad);
  const viewEl = pad.querySelector('#touch-view');

  const bind = (btn) => {
    const dir = btn.dataset.dir;
    const act = btn.dataset.act;
    const on = (e) => {
      e.preventDefault();
      if (dir) state[dir] = true;
      else if (act === 'fire') state.fire = true;
    };
    const off = (e) => {
      e.preventDefault();
      if (dir) state[dir] = false;
    };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('pointerleave', off);
  };
  pad.querySelectorAll('button').forEach(bind);

  // FA-r7: the indicator is a plain div, it takes no input at all. main.js
  // pushes the derived view into it every frame (L / DOWN / R).
  let lastView = '';
  const setView = (view) => {
    if (!viewEl || view === lastView) return;
    lastView = view;
    viewEl.textContent = `AIM ${AIM.touchLetters[view] || 'R'}`;
    viewEl.dataset.view = view;
  };

  // FA-r9: the help text lives in a hidden overlay; the round info button in
  // the top-right corner opens / closes it; a tap on the dim backdrop closes it.
  const helpBtn = document.getElementById('help-btn');
  const helpOverlay = document.getElementById('help-overlay');
  const showHelp = (open) => {
    if (!helpOverlay) return;
    helpOverlay.hidden = !open;
    if (helpBtn) helpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  const flipHelpOverlay = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    showHelp(helpOverlay.hidden);
  };
  if (helpBtn) {
    helpBtn.addEventListener('click', flipHelpOverlay);
    helpBtn.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') flipHelpOverlay(e);
    });
  }
  if (helpOverlay) {
    // tap outside the panel (on the dim backdrop) closes it
    helpOverlay.addEventListener('pointerdown', (e) => {
      if (e.target === helpOverlay) showHelp(false);
    });
  }

  return {
    state,
    snapshot,
    setView,
    flipHelpOverlay,
    showHelp,
    touchEnabled: isTouch,
  };
}
