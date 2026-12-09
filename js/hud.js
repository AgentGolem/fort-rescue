// HUD strip drawn at the top of the canvas: fuel bar, pilots, navatron radar,
// facing mode, score and the prisoner rescue counter.

import { HUD_H, CHOPPER as C, PRISONER, RADAR, FORT_STATE } from './config.js';
import { drawNavatron } from './radar.js';
import { fortStatus } from './fort.js';

export function drawHud(ctx, game) {
  const w = game.cam.w;
  ctx.fillStyle = '#101014';
  ctx.fillRect(0, 0, w, HUD_H);
  ctx.fillStyle = '#2a2a33';
  ctx.fillRect(0, HUD_H - 1, w, 1);

  ctx.font = '11px "Courier New", monospace';
  ctx.textBaseline = 'middle';

  // fuel bar
  ctx.fillStyle = '#8a8a95';
  ctx.fillText('FUEL', 10, HUD_H / 2);
  const bx = 46, bw = 220, bh = 12;
  ctx.fillStyle = '#23232c';
  ctx.fillRect(bx, HUD_H / 2 - bh / 2, bw, bh);
  const frac = game.chopper.fuel / C.startFuel;
  ctx.fillStyle = frac > 0.5 ? '#49d08a' : frac > 0.2 ? '#f2c14e' : '#e2554a';
  ctx.fillRect(bx + 1, HUD_H / 2 - bh / 2 + 1, (bw - 2) * frac, bh - 2);
  ctx.strokeStyle = '#4a4a57';
  ctx.strokeRect(bx + 0.5, HUD_H / 2 - bh / 2 + 0.5, bw - 1, bh - 1);

  // lives
  ctx.fillStyle = '#8a8a95';
  ctx.fillText('PILOTS', bx + bw + 18, HUD_H / 2);
  for (let i = 0; i < C.maxLives; i++) {
    ctx.fillStyle = i < game.lives ? '#d9d2c5' : '#33333d';
    const x = bx + bw + 70 + i * 18;
    ctx.fillRect(x, HUD_H / 2 - 4, 12, 8);
  }

  // score
  ctx.fillStyle = '#8a8a95';
  ctx.fillText('SCORE', w - 190, HUD_H / 2);
  ctx.fillStyle = '#d9d2c5';
  ctx.fillText(String(game.score).padStart(6, '0'), w - 154, HUD_H / 2);

  // facing mode readout
  ctx.fillStyle = '#8a8a95';
  ctx.fillText('AIM', w - 260, HUD_H / 2);
  ctx.fillStyle = game.chopper.mode === 'front' ? '#c8a2ff' : '#8fe3ff';
  ctx.fillText(game.chopper.mode === 'front' ? 'FRONT' : 'SIDE', w - 234, HUD_H / 2);

  // rescued prisoners (FA-r3: cavern 2 holds five, cavern 1 still four)
  const total = game.prisonersTotal || PRISONER.count;
  ctx.fillStyle = '#8a8a95';
  ctx.fillText('RESCUED', w - 96, HUD_H / 2);
  ctx.fillStyle = game.rescued >= total ? '#49d08a' : '#d9d2c5';
  ctx.fillText(`${game.rescued}/${total}`, w - 42, HUD_H / 2);

  // navatron radar panel: whole cavern, copter / enemy / prisoner blips
  drawNavatron(ctx, game, game.radarMap);

  // FA-r3 fort status, tucking in right beside the (untouched) radar panel:
  // LOCKED until the doors are blown, OPEN once one is, BOOM after the device
  const st = fortStatus(game);
  ctx.font = '9px "Courier New", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = st === FORT_STATE.BOOM ? '#49d08a'
    : st === FORT_STATE.OPEN ? '#f2c14e' : '#8a8a95';
  const fortText = `FORT ${st}`;
  ctx.fillText(fortText, RADAR.x - 4 - ctx.measureText(fortText).width, HUD_H - 7);
}
