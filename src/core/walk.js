// One person walking around, who cannot pass through walls or sofas.

import { BODY } from './paths.js';

export const EYE = 64; // inches from the floor

/** Push a point out of every rectangle it is too close to. */
export function pushOut(point, boxes, body = BODY - 1) {
  let { x, y } = point;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const { x0, x1, y0, y1 } of boxes) {
      const nx = Math.min(Math.max(x, x0), x1);
      const ny = Math.min(Math.max(y, y0), y1);
      const dx = x - nx;
      const dy = y - ny;
      const away = Math.hypot(dx, dy);
      if (away >= body) continue;
      moved = true;
      if (away > 1e-6) {
        x = nx + (dx / away) * body;
        y = ny + (dy / away) * body;
        continue;
      }
      // Inside the box: leave by the nearest side.
      const outs = [[x - x0, -1, 0], [x1 - x, 1, 0], [y - y0, 0, -1], [y1 - y, 0, 1]].sort((p, q) => p[0] - q[0])[0];
      x += outs[1] * (outs[0] + body);
      y += outs[2] * (outs[0] + body);
    }
    if (!moved) break;
  }
  return { x, y };
}

/** Take a step in small pieces, so that nothing thin is jumped over. */
export function stepTo(from, dx, dy, boxes) {
  const pieces = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
  let at = from;
  for (let n = 0; n < pieces; n++) at = pushOut({ x: at.x + dx / pieces, y: at.y + dy / pieces }, boxes);
  return at;
}
