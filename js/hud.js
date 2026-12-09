// HUD strip drawn at the top of the canvas: fuel bar, pilots, navatron radar,
// facing mode, score, the prisoner rescue counter and the FA-r5 SND marker.
// Every colour comes from PALETTE in config.js - the strip geometry is the
// same as FA-r4, only the C64 palette and the sound marker are new.

import { HUD_H, CHOPPER as C, PRISONER, RADAR, FORT_STATE, AIM, PALETTE as P } from './config.js';
import { drawNavatron } from './radar.js';
import { fortStatus } from './fort.js';
import { isMuted } from './audio.js';

export function drawHud(ctx, game) {
  const w = game.cam.w;
  ctx.fillStyle = P.hudBg;
  ctx.fillRect(0, 0, w, HUD_H);
  ctx.fillStyle = P.hudRule;
  ctx.fillRect(0, HUD_H - 1, w, 1);

  ctx.font = '11px "Courier New", monospace';
  ctx.textBaseline = 'middle';

  // fuel bar
  ctx.fillStyle = P.hudLabel;
  ctx.fillText('FUEL', 10, HUD_H / 2);
  const bx = 46, bw = 220, bh = 12;
  ctx.fillStyle = P.hudTrack;
  ctx.fillRect(bx, HUD_H / 2 - bh / 2, bw, bh);
  const frac = game.chopper.fuel / C.startFuel;
  ctx.fillStyle = frac > 0.5 ? P.fuelGood : frac > 0.2 ? P.fuelWarn : P.fuelBad;
  ctx.fillRect(bx + 1, HUD_H / 2 - bh / 2 + 1, (bw - 2) * frac, bh - 2);
  ctx.strokeStyle = P.hudTrackEdge;
  ctx.strokeRect(bx + 0.5, HUD_H / 2 - bh / 2 + 0.5, bw - 1, bh - 1);

  // lives
  ctx.fillStyle = P.hudLabel;
  ctx.fillText('PILOTS', bx + bw + 18, HUD_H / 2);
  for (let i = 0; i < C.maxLives; i++) {
    ctx.fillStyle = i < game.lives ? P.hudValue : P.hudPilotOff;
    const x = bx + bw + 70 + i * 18;
    ctx.fillRect(x, HUD_H / 2 - 4, 12, 8);
  }

  // score
  ctx.fillStyle = P.hudLabel;
  ctx.fillText('SCORE', w - 190, HUD_H / 2);
  ctx.fillStyle = P.hudValue;
  ctx.fillText(String(game.score).padStart(6, '0'), w - 154, HUD_H / 2);

  // FA-r7 derived view readout: L / v / R (v = nose pitched at the player)
  const view = game.chopper.view || 'right';
  ctx.fillStyle = P.hudLabel;
  ctx.fillText('AIM', w - 260, HUD_H / 2);
  ctx.fillStyle = view === 'front' ? P.shotBomb : P.shotRocket;
  ctx.fillText(AIM.letters[view] || 'R', w - 234, HUD_H / 2);

  // FA-r5: master sound state, small marker right beside the AIM readout.
  // M toggles it (see audio.js), and the state survives a reload.
  const muted = isMuted();
  ctx.font = '9px "Courier New", monospace';
  ctx.fillStyle = muted ? P.sndOff : P.sndOn;
  ctx.fillText(muted ? 'SND OFF' : 'SND ON', w - 260, HUD_H - 7);
  ctx.font = '11px "Courier New", monospace';

  // rescued prisoners (FA-r3: cavern 2 holds five, cavern 1 still four)
  const total = game.prisonersTotal || PRISONER.count;
  ctx.fillStyle = P.hudLabel;
  ctx.fillText('RESCUED', w - 96, HUD_H / 2);
  ctx.fillStyle = game.rescued >= total ? P.fuelGood : P.hudValue;
  ctx.fillText(`${game.rescued}/${total}`, w - 42, HUD_H / 2);

  // navatron radar panel: whole cavern, copter / enemy / prisoner blips
  drawNavatron(ctx, game, game.radarMap);

  // FA-r3 fort status, tucking in right beside the (untouched) radar panel:
  // LOCKED until the doors are blown, OPEN once one is, BOOM after the device
  const st = fortStatus(game);
  ctx.font = '9px "Courier New", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = st === FORT_STATE.BOOM ? P.fortBoom
    : st === FORT_STATE.OPEN ? P.fortOpen : P.fortLocked;
  const fortText = `FORT ${st}`;
  ctx.fillText(fortText, RADAR.x - 4 - ctx.measureText(fortText).width, HUD_H - 7);
}
