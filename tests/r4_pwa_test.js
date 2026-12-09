// FA-r4 PWA packaging checks. Plain node, no dependencies, no browser.
// Run: node tests/r4_pwa_test.js
//
// Asserts:
//   1. manifest.webmanifest parses as JSON and carries name, short_name,
//      start_url, display standalone, orientation landscape and 2 icons.
//   2. both icon files referenced by the manifest exist on disk.
//   3. sw.js exists, declares a versioned fort-* cache, skipWaiting,
//      clients.claim, cache-first fetch, and its explicit precache array
//      covers EVERY app file that actually exists (index.html, css, js/,
//      assets/) - diffed in both directions.
//   4. index.html links the manifest, sets theme-color and registers the
//      service worker with relative paths, and ships the tap-to-start card
//      plus the viewport / touch hardening.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const norm = (s) => s.replace(/^\.\//, '').replace(/^\/+/, '');

// ---------------------------------------------------------------- manifest
function testManifest() {
  assert.ok(exists('manifest.webmanifest'), 'manifest.webmanifest exists');
  const raw = read('manifest.webmanifest');
  let m;
  assert.doesNotThrow(() => { m = JSON.parse(raw); }, 'manifest.webmanifest parses as JSON');

  assert.equal(typeof m.name, 'string', 'manifest has a name');
  assert.equal(m.name, 'Fort Rescue - retro cavern remake', 'manifest name');
  assert.equal(m.short_name, 'Fort Rescue', 'manifest short_name');
  assert.ok(typeof m.start_url === 'string' && m.start_url.length > 0, 'manifest has start_url');
  assert.equal(m.start_url, './', 'start_url is relative');
  assert.equal(m.display, 'standalone', 'display standalone');
  assert.equal(m.orientation, 'landscape', 'orientation landscape');
  assert.equal(m.background_color, '#000000', 'background_color #000000');
  assert.equal(m.theme_color, '#000000', 'theme_color #000000');

  assert.ok(Array.isArray(m.icons), 'manifest icons is an array');
  assert.equal(m.icons.length, 2, 'exactly 2 icons');
  for (const ic of m.icons) {
    assert.ok(typeof ic.src === 'string' && ic.src.length > 0, 'icon has src');
    assert.ok(ic.sizes, 'icon declares sizes');
    assert.ok(ic.type, 'icon declares type');
  }
  return `manifest: "${m.name}" / ${m.display} / ${m.orientation} / ${m.icons.length} icons`;
}

// ------------------------------------------------------------------ icons
function testIcons() {
  const m = JSON.parse(read('manifest.webmanifest'));
  for (const ic of m.icons) {
    const p = norm(ic.src);
    assert.ok(exists(p), `icon file ${p} exists`);
    const svg = read(p);
    assert.ok(svg.includes('<svg'), `${p} is an SVG`);
    assert.ok(/512/.test(svg), `${p} is a 512 grid`);
    // only the SVG namespace URI may be an absolute URL - no fetched images/fonts
    const urls = svg.match(/https?:\/\/[^"'\s>]+/g) || [];
    assert.deepEqual(urls.filter((u) => !u.startsWith('http://www.w3.org/2000/svg')), [],
      `${p} is hand-written, no external refs`);
    assert.ok(!/xlink:href|<image|<use\b|url\(/.test(svg), `${p} draws with inline rects only`);
  }
  assert.ok(exists('assets/icon-512.svg'), 'assets/icon-512.svg exists');
  assert.ok(exists('assets/icon-maskable-512.svg'), 'assets/icon-maskable-512.svg exists');
  const purposes = JSON.parse(read('manifest.webmanifest')).icons.map((i) => i.purpose);
  assert.ok(purposes.includes('maskable'), 'one icon is purpose maskable');
  return 'assets/icon-512.svg + assets/icon-maskable-512.svg exist, one is maskable';
}

// ------------------------------------------------------------- sw precache
function walk(rel) {
  // every file under a directory, relative to ROOT, forward slashes
  const out = [];
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return out;
  for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
    const p = `${rel}/${ent.name}`;
    if (ent.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

function appFilesOnDisk() {
  const files = ['index.html'];
  for (const rel of ['']) {
    for (const ent of fs.readdirSync(path.join(ROOT, rel))) {
      const abs = path.join(ROOT, rel, ent);
      if (fs.statSync(abs).isFile() && ent.endsWith('.css')) files.push(ent);
    }
  }
  files.push('manifest.webmanifest');
  files.push(...walk('js'));
  files.push(...walk('assets'));
  return files.filter((f) => fs.statSync(path.join(ROOT, f)).isFile()).sort();
}

function testSw() {
  assert.ok(exists('sw.js'), 'sw.js exists at the repo root');
  const sw = read('sw.js');

  const cache = sw.match(/const\s+CACHE\s*=\s*['"](fort-[A-Za-z0-9_.-]+)['"]/);
  assert.ok(cache, 'sw.js declares a versioned fort-* cache name');
  assert.match(cache[1], /^fort-v\d+$/, `cache name is versioned (${cache[1]})`);

  assert.ok(/skipWaiting\s*\(\s*\)/.test(sw), 'sw.js calls skipWaiting()');
  assert.ok(/clients\.claim\s*\(\s*\)/.test(sw), 'sw.js calls clients.claim()');
  assert.ok(/caches\.keys\s*\(\s*\)/.test(sw) && /startsWith\(['"]fort-['"]\)/.test(sw)
    && /caches\.delete\s*\(/.test(sw), 'sw.js activate deletes old fort-* caches');
  assert.ok(/caches\.match\s*\(/.test(sw) && /\bfetch\s*\(\s*e\.request\s*\)/.test(sw),
    'sw.js is cache-first with a network fallback');
  assert.ok(/caches\.open\s*\(\s*CACHE\s*\)/.test(sw) && /addAll\s*\(/.test(sw),
    'sw.js precaches on install');

  // pull the explicit precache array out of the source
  const m = sw.match(/(?:const|let|var)\s+\w+\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(m, 'sw.js contains an explicit precache array');
  const listed = [...m[1].matchAll(/['"]([^'"]+)['"]/g)]
    .map((g) => norm(g[1]))
    .filter((p) => p !== '' && p !== './');
  assert.ok(listed.length > 0, 'precache array is not empty');
  assert.equal(new Set(listed).size, listed.length, 'precache array has no duplicates');

  // every app file on disk must be listed, and vice versa
  const disk = appFilesOnDisk();
  const missing = disk.filter((f) => !listed.includes(norm(f)));
  const stale = listed.filter((p) => !disk.includes(p));
  assert.deepEqual(missing, [], 'precache array is missing app files that exist');
  assert.deepEqual(stale, [], 'precache array lists files that do not exist');
  assert.ok(listed.includes('index.html'), 'index.html precached');
  assert.ok(listed.includes('manifest.webmanifest'), 'manifest precached');
  assert.ok(listed.filter((p) => p.startsWith('js/')).length === walk('js').length,
    'every js module precached');

  return `sw.js cache "${cache[1]}": ${listed.length} precached files == ${disk.length} app files on disk (no drift)`;
}

// --------------------------------------------------------------- index.html
function testIndex() {
  const h = read('index.html');

  assert.match(h, /<link[^>]+rel=["']manifest["'][^>]+href=["']\.?\/?manifest\.webmanifest["']/,
    'index.html links the manifest');
  assert.match(h, /<meta[^>]+name=["']theme-color["'][^>]+content=["']#000000["']/,
    'index.html sets theme-color #000000');
  assert.match(h, /navigator\.serviceWorker\.register\s*\(\s*['"]\.\/sw\.js['"]\s*,\s*\{\s*scope:\s*['"]\.\/['"]\s*\}/,
    'index.html registers ./sw.js with scope ./');
  assert.match(h, /serviceWorker['"]?\s+in\s+navigator/, 'sw registration is feature-detected');

  // touch hardening + tap-to-start chrome
  assert.match(h, /user-scalable=no/, 'viewport disables pinch zoom');
  assert.match(h, /viewport-fit=cover/, 'viewport uses viewport-fit=cover');
  assert.ok(exists('js/boot.js'), 'js/boot.js (tap-to-start / fullscreen) exists');
  const boot = read('js/boot.js');
  assert.match(boot, /requestFullscreen/, 'boot.js requests fullscreen');
  assert.match(boot, /try\s*\{[\s\S]*requestFullscreen/, 'fullscreen request is guarded by try/catch');
  assert.match(boot, /display-mode:\s*standalone/, 'fullscreen skipped when standalone');
  assert.match(boot, /id\s*=\s*['"]start['"]|card\.id\s*=\s*['"]start['"]/, 'start card exists');
  assert.match(boot, /classList\.add\(['"]gone['"]\)/, 'first tap hides the start card');
  assert.match(boot, /addEventListener\(['"]pointerdown['"]/, 'canvas tap is wired to start');

  const css = read('styles.css');
  assert.match(css, /#game\s*\{[^}]*touch-action:\s*none/, 'canvas keeps touch-action none');
  assert.match(css, /#start\.gone\s*\{[^}]*display:\s*none/, 'start card hides after the tap');
  const input = read('js/input.js');
  assert.match(input, /pointerdown/, 'touch d-pad handlers still in place');
  assert.match(input, /data-dir="up"/, 'd-pad still rendered by input.js');

  return 'index.html: manifest link, theme-color, ./sw.js registration, tap-to-start card';
}

const results = [
  testManifest(),
  testIcons(),
  testSw(),
  testIndex(),
];
console.log('FA-r4 PWA test: OK');
for (const r of results) console.log('  - ' + r);
console.log('assertions passed, exit 0');
