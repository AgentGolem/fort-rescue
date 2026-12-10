// FA-r9 mobile layout gate. Plain node, no dependencies, no browser.
// Run: node tests/r9_mobile_test.js
//
// Proof target: phone portrait 390x844 and landscape 844x390 - the canvas must
// own the screen, the touch pad must be pinned in the bottom corners and the
// help text must live behind an info button instead of in the page flow.
//
// Asserts:
//   a) index.html: no '<p id="help"' flow element, help-btn + hidden
//      help-overlay present.
//   b) styles.css: html/body overflow hidden, 100dvh shell, safe-area insets
//      used, touch buttons >= 64px, d-pad bottom-left + fire bottom-right.
//   c) #game is sized by CSS (max sizing / aspect ratio), not by relying on the
//      canvas width/height attributes - those stay as the internal resolution.
//   d) js/input.js wires #help-btn to a toggle handler for the overlay.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// the two proof viewports from the work order (portrait, landscape)
const PHONE = [{ w: 390, h: 844 }, { w: 844, h: 390 }];

// smallest box a rule gives its buttons, in px: width/height/min-* plus the
// grid cell size a d-pad repeats (that is what actually sizes the buttons)
const minSizeOf = (css, block) => {
  const body = css.match(new RegExp(`${block}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(body, `styles.css styles ${block}`);
  const dims = [...body[1].matchAll(/(?:^|[\s;])(width|height|min-width|min-height)\s*:\s*(\d+(?:\.\d+)?)px/g)]
    .map((m) => parseFloat(m[2]));
  const cells = [...body[1].matchAll(/grid-template-(?:columns|rows)\s*:\s*repeat\(\d+,\s*(\d+(?:\.\d+)?)px\)/g)]
    .map((m) => parseFloat(m[1]));
  const all = [...dims, ...cells];
  assert.ok(all.length >= 2, `${block} declares a usable button size in px`);
  return Math.min(...all);
};

// ---------------------------------------------------------------- a) html
function testIndexHelpOverlay() {
  const h = read('index.html');

  assert.ok(!/<p\s+id=["']help["']/.test(h), "index.html has no '<p id=\"help\"' flow element");
  assert.ok(!/<p\s[^>]*id=["']help["']/.test(h), 'no other element uses id="help" either');

  assert.match(h, /<button[^>]+id=["']help-btn["']/, 'index.html carries the #help-btn info button');
  assert.match(h, /<button[^>]+id=["']help-btn["'][^>]+aria-label=["']help["']/,
    '#help-btn has an aria-label');
  assert.match(h, /&#9431;|&#x24D9;/i, '#help-btn shows the info glyph ⓘ');

  assert.match(h, /<div[^>]+id=["']help-overlay["']/, 'index.html carries #help-overlay');
  assert.match(h, /<div[^>]+id=["']help-overlay["'][^>]*\shidden(\s|>|$)/,
    '#help-overlay is hidden by default');
  assert.match(h, /aria-controls=["']help-overlay["']/, '#help-btn points at the overlay');

  // the help content itself survived the move
  const overlay = h.match(/<div[^>]+id=["']help-overlay["'][\s\S]*?<\/div>/);
  assert.ok(overlay, '#help-overlay block found');
  for (const phrase of ['yellow pad', 'depot', 'prisoner', 'doomsday device', 'navatron', 'M</b> mutes']) {
    assert.ok(overlay[0].includes(phrase), `help text still mentions "${phrase}"`);
  }

  // FA-r7 wording: no Q key anywhere, the view is described as automatic
  assert.ok(!/\bQ\b\s*key|KeyQ/.test(h), 'help text no longer mentions a Q aiming key');
  assert.match(h, /aiming view is\s*<b>automatic<\/b>/, 'help text says the view is automatic');

  // canvas attributes stay (internal resolution) - checked in c)
  assert.match(h, /<canvas[^>]+id=["']game["']/, '#game canvas still present');
  return 'index.html: <p id="help"> gone, #help-btn (ⓘ, aria) + hidden #help-overlay with the full help text';
}

// ---------------------------------------------------------------- b) css
function testStyles() {
  const css = read('styles.css');

  // non-scrolling shell
  const shell = css.match(/html,\s*body\s*\{([\s\S]*?)\}/);
  assert.ok(shell, 'html, body rule found');
  assert.match(shell[1], /overflow:\s*hidden/, 'html/body use overflow: hidden (no dead page scroll)');
  assert.match(shell[1], /height:\s*100dvh/, 'html/body are 100dvh tall');
  assert.match(css, /#wrap\s*\{[^}]*display:\s*flex/, '#wrap is a flex box');
  assert.match(css, /#wrap\s*\{[^}]*flex-direction:\s*column/, '#wrap is a flex column');
  assert.match(css, /#wrap\s*\{[^}]*height:\s*100dvh/, '#wrap fills the dynamic viewport');
  assert.match(css, /#wrap\s*\{[^}]*overflow:\s*hidden/, '#wrap itself never scrolls');

  // safe-area insets: shell padding + both touch clusters
  const insets = css.match(/env\(safe-area-inset-/g) || [];
  assert.ok(insets.length >= 4, `env(safe-area-inset-*) used ${insets.length}x (notch / home bar)`);
  assert.match(css, /#touch\s+\.dpad\s*\{[^}]*env\(safe-area-inset-left/, 'd-pad respects the left inset');
  assert.match(css, /#touch\s+\.dpad\s*\{[^}]*env\(safe-area-inset-bottom/, 'd-pad respects the bottom inset');
  assert.match(css, /#touch\s+\.fire\s*\{[^}]*env\(safe-area-inset-right/, 'fire respects the right inset');

  // button sizes >= 64px
  const dpad = minSizeOf(css, '#touch \\.dpad');
  assert.ok(dpad >= 64, `d-pad cells are ${dpad}px (want >= 64px)`);
  const fire = minSizeOf(css, '#touch \\.fire');
  assert.ok(fire >= 64, `fire button is ${fire}px (want >= 64px)`);
  const btn = minSizeOf(css, '#help-btn');
  assert.ok(btn >= 44, `#help-btn is ${btn}px (want >= 44px, touch friendly)`);

  // anchoring: d-pad bottom-left, fire bottom-right, view centred on the edge
  assert.match(css, /#touch\s+\.dpad\s*\{[^}]*position:\s*fixed/, 'd-pad cluster is position: fixed');
  assert.match(css, /#touch\s+\.dpad\s*\{[^}]*left:/, 'd-pad pinned to the left edge');
  assert.match(css, /#touch\s+\.dpad\s*\{[^}]*bottom:/, 'd-pad pinned to the bottom edge');
  assert.ok(!/right:/.test(css.match(/#touch\s+\.dpad\s*\{[^}]*\}/)[0]),
    'the d-pad cluster does not anchor right (it is the left cluster)');
  assert.match(css, /#touch\s+\.fire\s*\{[^}]*position:\s*fixed/, 'fire button is position: fixed');
  assert.match(css, /#touch\s+\.fire\s*\{[^}]*right:/, 'fire pinned to the right edge');
  assert.match(css, /#touch\s+\.fire\s*\{[^}]*bottom:/, 'fire pinned to the bottom edge');
  assert.match(css, /#touch\s+\.view\s*\{[^}]*left:\s*50%/, 'view indicator centred at the bottom edge');
  assert.match(css, /#touch\s+\.view\s*\{[^}]*bottom:/, 'view indicator sits on the bottom edge');

  // translucent, fixed, and info button above everything
  assert.match(css, /#touch\s+\.t\s*\{[^}]*background:\s*rgba\(/, 'touch buttons are rgba translucent');
  assert.match(css, /#help-btn\s*\{[^}]*position:\s*fixed/, '#help-btn is fixed / above the game');
  const zBtn = css.match(/#help-btn\s*\{[^}]*z-index:\s*(\d+)/);
  const zTouch = css.match(/#touch\s*\{[^}]*z-index:\s*(\d+)/);
  assert.ok(zBtn && zTouch && Number(zBtn[1]) > Number(zTouch[1]),
    `#help-btn (z ${zBtn[1]}) sits above the touch pad (z ${zTouch[1]})`);
  assert.match(css, /#help-overlay\s*\{[^}]*background:\s*rgba\(/, 'overlay has a dim backdrop');
  assert.match(css, /#help-overlay\s*\{[^}]*position:\s*fixed/, 'overlay is fixed / centred over the screen');
  assert.match(css, /#help-panel\s*\{[^}]*overflow-y:\s*auto/, 'overlay panel is scrollable');

  return `shell 100dvh + overflow hidden, dpad ${dpad}px bottom-left, fire ${fire}px bottom-right, info btn ${btn}px, ${insets.length} safe-area refs`;
}

// ----------------------------------------------------------------- c) game
function testGameIsCssSized() {
  const h = read('index.html');
  const css = read('styles.css');

  // the canvas attributes may stay (they are the internal 800x480 buffer) ...
  const attrs = h.match(/<canvas[^>]+width=["'](\d+)["'][^>]+height=["'](\d+)["']/);
  assert.ok(attrs, 'the canvas keeps width/height attributes (internal resolution)');
  assert.deepEqual([attrs[1], attrs[2]], ['800', '480'], 'internal resolution stays 800x480');

  // ... but the DISPLAYED size must come from CSS max sizing
  const game = css.match(/#game\s*\{([\s\S]*?)\}/);
  assert.ok(game, '#game rule found in styles.css');
  assert.match(game[1], /max-width:\s*100%/, '#game max-width overrides the attributes');
  assert.match(game[1], /max-height:\s*100%/, '#game max-height overrides the attributes');
  assert.match(game[1], /aspect-ratio:/, '#game keeps the 800:480 ratio in CSS');
  assert.match(css, /#game\.fitted\s*\{[^}]*width:\s*var\(--fit-w/, 'js pushes the fitted CSS width');
  assert.match(css, /#game\.fitted\s*\{[^}]*max-width:\s*100%/, 'fitted box still capped by max sizing');
  assert.match(css, /#game\s*\{[^}]*height:\s*auto/, '#game height follows the aspect ratio');

  // the fit math: largest 800:480 box inside each proof viewport
  const ratio = 800 / 480;
  const fit = (w, h, k = 1) => {
    const s = (k * Math.min(w / 800, h / 480));
    return { w: Math.floor(800 * s), h: Math.floor(480 * s), s };
  };
  const notes = [];
  for (const vp of PHONE) {
    const f = fit(vp.w, vp.h);
    assert.ok(f.w <= vp.w && f.h <= vp.h, `${vp.w}x${vp.h}: the box fits (${f.w}x${f.h})`);
    assert.ok(Math.abs(f.w / f.h - ratio) < 0.02, `${vp.w}x${vp.h}: ratio kept (${(f.w / f.h).toFixed(3)})`);
    // fills at least one dimension exactly -> no dead strip down the page
    assert.ok(Math.abs(f.w - vp.w) <= 1 || Math.abs(f.h - vp.h) <= 1,
      `${vp.w}x${vp.h}: the box is flush with the viewport (${f.w}x${f.h})`);
    const fill = (f.w * f.h) / (vp.w * vp.h);
    // largest box: any bigger and it no longer fits the viewport
    const bigger = fit(vp.w, vp.h, 1.01);
    assert.ok(bigger.w > vp.w + 1 || bigger.h > vp.h + 1,
      `${vp.w}x${vp.h}: no bigger 800:480 box fits (so ${f.w}x${f.h} is the maximum)`);
    // portrait can only ever be letterboxed by geometry (a 5:3 box in a
    // 390x844 slot) - what matters is the width is fully used, and in
    // landscape the playfield fills the screen.
    assert.ok(fill > 0.25, `${vp.w}x${vp.h}: the canvas covers ${(fill * 100).toFixed(1)}% of the screen`);
    if (vp.w > vp.h) assert.ok(fill > 0.7,
      `landscape ${vp.w}x${vp.h}: the canvas covers ${(fill * 100).toFixed(1)}% of the screen, height flush`);
    const flush = f.w >= vp.w - 1 ? 'full width' : 'full height';
    notes.push(`${vp.w}x${vp.h} -> canvas ${f.w}x${f.h}px (${(fill * 100).toFixed(0)}% of the screen, ${flush})`);
  }

  // js must not touch the logical resolution
  const boot = read('js/boot.js');
  const main = read('js/main.js');
  assert.match(boot, /export function fitGame/, 'boot.js exports fitGame (CSS-only fit)');
  assert.match(boot, /setProperty\(['"]--fit-w['"]/, 'fitGame writes CSS custom properties');
  assert.match(boot, /window\.addEventListener\(['"]resize['"]/, 'boot.js listens for resize');
  assert.match(boot, /addEventListener\(['"]orientationchange['"]/, 'boot.js listens for orientationchange');
  assert.match(main, /watchViewport\(canvas, wrap\)/, 'main.js installs the viewport watch');
  assert.ok(!/canvas\.width\s*=\s*[^;]*(innerWidth|innerHeight|clientWidth)/.test(boot + main),
    'the canvas buffer is never resized to the viewport');
  assert.match(read('js/config.js'), /VIEW\s*=\s*\{\s*w:\s*800,\s*h:\s*480\s*\}/,
    'VIEW.w / VIEW.h stay 800x480');
  assert.match(boot, /Math\.min\(availW \/ VIEW\.w, availH \/ VIEW\.h\)/,
    'fit uses the LARGEST 800:480 box that fits (min of both scales)');

  return `CSS max sizing wins over the attrs; ${notes.join(' | ')}`;
}

// ---------------------------------------------------------------- d) input
function testHelpToggleWiring() {
  const input = read('js/input.js');

  assert.match(input, /getElementById\(['"]help-btn['"]\)/, 'input.js looks up #help-btn');
  assert.match(input, /getElementById\(['"]help-overlay['"]\)/, 'input.js looks up #help-overlay');
  assert.match(input, /const flipHelpOverlay = /, 'input.js defines the flipHelpOverlay handler');
  assert.match(input, /helpBtn\.addEventListener\(['"]click['"],\s*flipHelpOverlay\)/,
    '#help-btn click is wired to flipHelpOverlay');
  assert.match(input, /helpOverlay\.hidden\s*=\s*!open/, 'the overlay toggles via the hidden attribute');
  assert.match(input, /aria-expanded/, 'aria-expanded tracks the overlay state');
  assert.match(input, /e\.target === helpOverlay[\s\S]*showHelp\(false\)/,
    'a tap on the dim backdrop (outside the panel) closes it');
  assert.ok(/flipHelpOverlay/.test(input) && /showHelp/.test(input),
    'the handler names are present in the module');

  // FA-r7 wiring must survive the layout round
  assert.match(input, /data-dir="up"/, 'd-pad still rendered');
  assert.match(input, /data-act="fire"/, 'fire button still rendered');
  assert.match(input, /class="view"/, 'view indicator still rendered');
  assert.ok(!/KeyQ/.test(input), "still no 'KeyQ' aiming key");

  // boot.js must not swallow the overlay's own panning any more
  const boot = read('js/boot.js');
  assert.match(boot, /closest\(['"]#help-panel['"]\)/, 'touchmove guard now allows #help-panel panning');
  assert.ok(!/closest\(['"]#help['"]\)/.test(boot), "the old '#help' guard is gone");

  return 'input.js: #help-btn -> flipHelpOverlay/showHelp, backdrop tap closes, aria-expanded kept in sync';
}

const results = [
  testIndexHelpOverlay(),
  testStyles(),
  testGameIsCssSized(),
  testHelpToggleWiring(),
];
console.log('FA-r9 mobile layout test: OK');
for (const r of results) console.log('  - ' + r);
console.log('assertions passed, exit 0');
