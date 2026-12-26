// What is under the pointer. The ray is { x, y, z, dx, dy, dz } in inches, with z up.

import { CATALOG, rectOf } from '../content/catalog.js';
import { HEAD } from './units.js';
import { footprint, roomAt, thickness, wallOf, wallsOf } from './walls.js';

/** Distance along the ray to a box, or Infinity. */
export function reach(ray, { x0, x1, y0, y1, z0, z1 }) {
  let enter = -Infinity;
  let leave = Infinity;
  for (const [from, way, low, high] of [[ray.x, ray.dx, x0, x1], [ray.y, ray.dy, y0, y1], [ray.z, ray.dz, z0, z1]]) {
    if (Math.abs(way) < 1e-9) {
      if (from < low || from > high) return Infinity;
      continue;
    }
    const [p, q] = [(low - from) / way, (high - from) / way];
    enter = Math.max(enter, Math.min(p, q));
    leave = Math.min(leave, Math.max(p, q));
  }
  return leave >= Math.max(enter, 0) ? Math.max(enter, 0) : Infinity;
}

/** Where the ray meets the level z, or null when it never does. */
export function onLevel(ray, z = 0) {
  const t = (z - ray.z) / ray.dz;
  return ray.dz < -1e-6 && t > 0 ? { x: ray.x + ray.dx * t, y: ray.y + ray.dy * t } : null;
}

/**
 * @param cut the height the walls are cut at
 * @param slack extra inches around thin things, so that a finger can catch them
 * @returns {{type: 'opening'|'item'|'wall'|'room', id?, wall?, room?, x, y, z} | null}
 */
export function pick(plan, ray, cut, slack = 0) {
  const walls = wallsOf(plan.rooms);
  const top = Math.max(cut, 1);
  let best = null;
  const offer = (t, found, bonus = 0) => {
    if (t < Infinity && (!best || t - bonus < best.t)) best = { ...found, t: t - bonus, real: t };
  };
  for (const wall of walls) {
    const box = footprint(wall);
    const [low, high] = wall.axis === 'v' ? ['x0', 'x1'] : ['y0', 'y1'];
    offer(reach(ray, { ...box, [low]: box[low] - slack, [high]: box[high] + slack, z0: 0, z1: top }), { type: 'wall', wall });
  }
  for (const item of plan.items) {
    const { h, walk } = CATALOG[item.kind];
    if (!walk) offer(reach(ray, { ...rectOf(item), z0: 0, z1: cut > 1 ? h : 1 }), { type: 'item', id: item.id }, 1);
  }
  for (const one of plan.openings) {
    const wall = wallOf(walls, one);
    if (!wall) continue;
    const deep = thickness(wall) / 2 + slack + 1;
    const half = one.width / 2;
    const box = one.axis === 'v' ? { x0: one.c - deep, x1: one.c + deep, y0: one.at - half, y1: one.at + half } : { x0: one.at - half, x1: one.at + half, y0: one.c - deep, y1: one.c + deep };
    const high = Math.min(HEAD, top);
    offer(reach(ray, { ...box, z0: Math.min(one.sill, high - 1), z1: high }), { type: 'opening', id: one.id }, 6);
  }
  const floor = onLevel(ray);
  if (!best && floor) {
    const rug = plan.items.findLast((item) => {
      const { x0, x1, y0, y1 } = rectOf(item);
      return CATALOG[item.kind].walk && floor.x > x0 && floor.x < x1 && floor.y > y0 && floor.y < y1;
    });
    const room = roomAt(plan.rooms, floor.x, floor.y);
    if (rug) return { type: 'item', id: rug.id, ...floor, z: 0 };
    return room ? { type: 'room', id: room.id, ...floor, z: 0 } : null;
  }
  if (!best) return null;
  const { t, real, ...found } = best;
  return { ...found, x: ray.x + ray.dx * real, y: ray.y + ray.dy * real, z: ray.z + ray.dz * real };
}
