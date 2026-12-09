// Input: keyboard (WASD + arrows move, F or SPACE fires, Q toggles facing
// front versus sideways) plus an on-screen d-pad + fire button that is only
// shown on touch devices.

const KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(target) {
  const state = {
    up: false, down: false, left: false, right: false,
    fire: false, toggle: false, restart: false,
  };

  const setKey = (code, down) => {
    const action = KEYS[code];
    if (action) state[action] = down;
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (KEYS[e.code]) { setKey(e.code, true); e.preventDefault(); return; }
    if (e.code === 'KeyF' || e.code === 'Space') { state.fire = true; e.preventDefault(); return; }
    if (e.code === 'KeyQ') { state.toggle = true; e.preventDefault(); return; }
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

  // per-frame snapshot with edge triggered fire / toggle
  const snapshot = () => {
    const s = {
      up: state.up, down: state.down, left: state.left, right: state.right,
      fire: state.fire, toggle: state.toggle, restart: state.restart,
    };
    state.fire = false;
    state.toggle = false;
    state.restart = false;
    return s;
  };

  // ---- touch controls: d-pad + fire + facing toggle
  const isTouch =
    'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;

  const pad = document.createElement('div');
  pad.id = 'touch';
  pad.hidden = !isTouch;
  pad.innerHTML = `
    <div class="dpad">
      <button class="t up" data-dir="up" aria-label="up">&#9650;</button>
      <button class="t left" data-dir="left" aria-label="left">&#9664;</button>
      <button class="t fire" data-act="fire" aria-label="fire">&#9679;</button>
      <button class="t right" data-dir="right" aria-label="right">&#9654;</button>
      <button class="t down" data-dir="down" aria-label="down">&#9660;</button>
    </div>
    <button class="t mode" data-act="mode">FRONT / SIDE</button>`;
  target.appendChild(pad);

  const bind = (btn) => {
    const dir = btn.dataset.dir;
    const act = btn.dataset.act;
    const on = (e) => {
      e.preventDefault();
      if (dir) state[dir] = true;
      else if (act === 'fire') state.fire = true;
      else if (act === 'mode') state.toggle = true;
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

  return {
    state,
    snapshot,
    touchEnabled: isTouch,
  };
}
