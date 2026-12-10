// FA-r4 boot chrome: tap-to-start overlay, fullscreen request on the first
// gesture, and touch hardening (no page scroll, no double-tap zoom, no
// pinch). Nothing here touches the game state machine - the loop in main.js
// runs from the start, the card is only a visible prompt over the canvas.

const isStandalone = () => {
  const nav = navigator;
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
  return nav.standalone === true; // iOS Safari
};

// FA-r5: the first tap is the user gesture WebAudio needs. audio.js creates
// its AudioContext lazily right here (never at import time) and starts the
// rotor hum loop; the game loop then drives its throttle, and game over stops
// it. M toggles the master gain (installed from main.js).
import { unlockAudio, rotorHum } from './audio.js';
import { VIEW } from './config.js';

let gestured = false;
export function audioSafe() {
  gestured = true;
  unlockAudio();
  rotorHum(0);
}
export const gestureSeen = () => gestured;

// FA-r9: fit #game to the viewport. The canvas keeps its internal 800x480
// resolution (VIEW.w / VIEW.h in config.js are never touched) - only the CSS
// box changes, scaled to the largest 800:480 rectangle that fits the available
// viewport, so the game fills the phone screen in portrait and landscape.
export function fitGame(canvas, wrap) {
  if (!canvas) return { w: 0, h: 0 };
  const availW = Math.max(1, (wrap && wrap.clientWidth) || window.innerWidth || VIEW.w);
  const availH = Math.max(1, (wrap && wrap.clientHeight) || window.innerHeight || VIEW.h);
  const scale = Math.min(availW / VIEW.w, availH / VIEW.h);
  const w = Math.max(1, Math.floor(VIEW.w * scale));
  const h = Math.max(1, Math.floor(VIEW.h * scale));
  canvas.classList.add('fitted');
  // CSS custom properties only - styles.css consumes them, no attribute change
  canvas.style.setProperty('--fit-w', `${w}px`);
  canvas.style.setProperty('--fit-h', `${h}px`);
  return { w, h };
}

// FA-r9: re-fit on every viewport change (resize, orientation flip, mobile
// URL-bar shrink). Returns the last fitted size for the gates / debugging.
export function watchViewport(canvas, wrap) {
  let last = fitGame(canvas, wrap);
  const refit = () => { last = fitGame(canvas, wrap); };
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', refit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);
  return { refit, fitted: () => last };
}

export function createBoot({ wrap, canvas }) {
  const card = document.createElement('div');
  card.id = 'start';
  card.setAttribute('role', 'button');
  card.setAttribute('tabindex', '0');
  card.innerHTML = `
    <div class="card">
      <div class="title">FORT RESCUE</div>
      <div class="sub">TAP / CLICK THE CAVERN TO START</div>
      <div class="tiny">landscape &middot; fullscreen &middot; plays offline</div>
    </div>`;
  wrap.appendChild(card);

  const goFullscreen = () => {
    if (isStandalone()) return; // already running as an installed app
    if (typeof document.documentElement.requestFullscreen !== 'function') return;
    try {
      const p = document.documentElement.requestFullscreen();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {
      // a browser that refuses fullscreen just keeps the page windowed
    }
  };

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    card.classList.add('gone');
    card.setAttribute('aria-hidden', 'true');
    audioSafe();
    goFullscreen();
  };

  // first visible canvas tap / click starts it; the card itself is a button
  canvas.addEventListener('pointerdown', start);
  card.addEventListener('pointerdown', start);
  card.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') start();
  });

  // ---- touch hardening (the d-pad in input.js keeps its own handlers)
  let lastTap = 0;
  window.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) e.preventDefault(); // pinch / stray second finger
    const now = e.timeStamp || Date.now();
    if (now - lastTap < 350) e.preventDefault(); // double-tap zoom
    lastTap = now;
  }, { passive: false });

  // FA-r9: no page scroll anywhere - the shell is a fixed flex column. Only
  // the help overlay panel pans vertically.
  window.addEventListener('touchmove', (e) => {
    if (e.target.closest && e.target.closest('#help-panel')) return;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // iOS zoom

  // FA-r9: keep the canvas box glued to the viewport while the chrome lives
  watchViewport(canvas, wrap);

  return {
    card,
    start,
    started: () => started,
  };
}
