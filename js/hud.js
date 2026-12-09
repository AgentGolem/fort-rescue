// HUD strip drawn at the top of the canvas: fuel bar, lives, score placeholder.

import { HUD_H, CHOPPER as C } from './config.js';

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

  // score placeholder
  ctx.fillStyle = '#8a8a95';
  ctx.fillText('SCORE', w - 150, HUD_H / 2);
  ctx.fillStyle = '#d9d2c5';
  ctx.fillText(String(game.score).padStart(6, '0'), w - 104, HUD_H / 2);

  // facing mode readout
  ctx.fillStyle = '#8a8a95';
  ctx.fillText('AIM', w - 250, HUD_H / 2);
  ctx.fillStyle = game.chopper.mode === 'front' ? '#c8a2ff' : '#8fe3ff';
  ctx.fillText(game.chopper.mode === 'front' ? 'FRONT' : 'SIDE', w - 224, HUD_H / 2);
}
