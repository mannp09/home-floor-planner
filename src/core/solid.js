// Turns the walls into one solid with every doorway and window cut out. Where walls
// cross there is a single corner, with no hidden faces and nothing drawn twice.
//
// The house is cut into slabs along every edge of every wall and opening. A block is
// full or empty, and a face is made wherever a full one meets an empty one.

import { HEAD, WALL } from './units.js';
import { footprint, gap, wallOf, wallsOf } from './walls.js';

/** Boxes of wall: { x0, x1, y0, y1, z0, z1 }, already split around the openings. */
export function wallBoxes(plan) {
  const walls = wallsOf(plan.rooms);
  const boxes = [];
  for (const wall of walls) {
    const box = footprint(wall);
    const [low, high] = wall.axis === 'v' ? ['y0', 'y1'] : ['x0', 'x1'];
    const holes = plan.openings.filter((one) => wallOf(walls, one) === wall).sort((p, q) => p.at - q.at);
    let from = box[low];
    for (const hole of holes) {
      const [p, q] = [hole.at - hole.width / 2, hole.at + hole.width / 2];
      boxes.push({ ...box, [low]: from, [high]: p, z0: 0, z1: WALL });
      if (hole.sill > 0) boxes.push({ ...box, [low]: p, [high]: q, z0: 0, z1: hole.sill });
      if (HEAD < WALL) boxes.push({ ...box, [low]: p, [high]: q, z0: HEAD, z1: WALL });
      from = q;
    }
    boxes.push({ ...box, [low]: from, z0: 0, z1: WALL });
  }
  return boxes;
}

const sorted = (values) => [...new Set(values)].sort((p, q) => p - q);

/**
 * Calls `face(corners, normal, middle, floor)` for every visible rectangle of the solid.
 * corners are four [x, y, z] going round it, middle is a point just outside it, and
 * floor is the bottom of the block it belongs to. `cap`, if given, gets the hidden top of
 * every block that has another above it: that is what shows when the walls are cut there.
 */
export function eachFace(boxes, face, cap) {
  const xs = sorted(boxes.flatMap(({ x0, x1 }) => [x0, x1]));
  const ys = sorted(boxes.flatMap(({ y0, y1 }) => [y0, y1]));
  const zs = sorted(boxes.flatMap(({ z0, z1 }) => [z0, z1]));
  const [nx, ny, nz] = [xs.length - 1, ys.length - 1, zs.length - 1];
  const full = new Uint8Array(nx * ny * nz);
  const index = (i, j, k) => (k * ny + j) * nx + i;
  for (const box of boxes) {
    const [i0, i1] = [xs.indexOf(box.x0), xs.indexOf(box.x1)];
    const [j0, j1] = [ys.indexOf(box.y0), ys.indexOf(box.y1)];
    const [k0, k1] = [zs.indexOf(box.z0), zs.indexOf(box.z1)];
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) full[index(i, j, k)] = 1;
  }
  const solid = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && full[index(i, j, k)] === 1;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (!solid(i, j, k)) continue;
        const [x0, x1, y0, y1, z0, z1] = [xs[i], xs[i + 1], ys[j], ys[j + 1], zs[k], zs[k + 1]];
        const [mx, my, mz] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
        if (!solid(i - 1, j, k)) face([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0], [x0 - 1, my, mz], z0);
        if (!solid(i + 1, j, k)) face([[x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1]], [1, 0, 0], [x1 + 1, my, mz], z0);
        if (!solid(i, j - 1, k)) face([[x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1]], [0, -1, 0], [mx, y0 - 1, mz], z0);
        if (!solid(i, j + 1, k)) face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], [mx, y1 + 1, mz], z0);
        const top = [[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]];
        if (!solid(i, j, k + 1)) face(top, [0, 0, 1], [mx, my, z1 + 1], z0);
        else cap?.(top, z0);
        if (k > 0 && !solid(i, j, k - 1)) face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], [mx, my, z0 - 1], z0);
      }
    }
  }
}

/** Openings with the box of air each one makes, for glass, frames and doors. */
export function holes(plan) {
  const walls = wallsOf(plan.rooms);
  return plan.openings.map((opening) => ({ opening, wall: wallOf(walls, opening), box: { ...gap(opening, 3), z0: opening.sill, z1: HEAD } })).filter(({ wall }) => wall);
}
