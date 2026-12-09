// Camera: follows the copter, scrolls in all four directions, clamped at the
// level borders.

export function createCamera(viewW, viewH) {
  return { x: 0, y: 0, w: viewW, h: viewH };
}

export function clampCamera(cam, levelPxW, levelPxH) {
  const maxX = Math.max(0, levelPxW - cam.w);
  const maxY = Math.max(0, levelPxH - cam.h);
  if (cam.x < 0) cam.x = 0;
  if (cam.x > maxX) cam.x = maxX;
  if (cam.y < 0) cam.y = 0;
  if (cam.y > maxY) cam.y = maxY;
  return cam;
}

export function updateCamera(cam, target, levelPxW, levelPxH, dt, follow = 6.5) {
  const wantX = target.x - cam.w / 2;
  const wantY = target.y - cam.h / 2;
  const k = 1 - Math.exp(-follow * dt);
  cam.x += (wantX - cam.x) * k;
  cam.y += (wantY - cam.y) * k;
  return clampCamera(cam, levelPxW, levelPxH);
}
