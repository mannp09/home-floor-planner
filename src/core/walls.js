// Walls are never stored. They are worked out from the rooms: where two rooms meet
// there is one inside wall, and every other edge is an outside wall.
//
// A wall is { axis, c, from, to, a, b }. A 'v' wall runs down the page at x = c and
// an 'h' wall runs across it at y = c. a is the room to the left or above, b the room
// to the right or below. One of them is null on an outside wall.

import { INNER, OUTER } from './units.js';

export const thickness = (wall) => (wall.a && wall.b ? INNER : OUTER);
export const isOutside = (wall) => !wall.a || !wall.b;
export const span = (room, axis) => (axis === 'v' ? [room.y, room.y + room.h] : [room.x, room.x + room.w]);
export const near = (room, axis) => (axis === 'v' ? room.x : room.y);
export const far = (room, axis) => (axis === 'v' ? room.x + room.w : room.y + room.h);
export const overlap = ([a, b], [c, d]) => Math.min(b, d) - Math.max(a, c);

export function wallsOf(rooms) {
  const walls = [];
  for (const axis of ['v', 'h']) {
    const lines = new Set(rooms.flatMap((room) => [near(room, axis), far(room, axis)]));
    for (const c of lines) {
      const before = rooms.filter((room) => far(room, axis) === c);
      const after = rooms.filter((room) => near(room, axis) === c);
      const stops = [...new Set([...before, ...after].flatMap((room) => span(room, axis)))].sort((p, q) => p - q);
      let last = null;
      for (let i = 0; i + 1 < stops.length; i++) {
        const [from, to] = [stops[i], stops[i + 1]];
        const holds = (room) => overlap(span(room, axis), [from, to]) > 0;
        const a = before.find(holds)?.id ?? null;
        const b = after.find(holds)?.id ?? null;
        if (!a && !b) {
          last = null;
        } else if (last && last.a === a && last.b === b) {
          last.to = to;
        } else {
          last = { axis, c, from, to, a, b };
          walls.push(last);
        }
      }
    }
  }
  return walls;
}

export const roomAt = (rooms, x, y) => rooms.find((room) => x > room.x && x < room.x + room.w && y > room.y && y < room.y + room.h) ?? null;

/** The floor you can stand on: the room less half of each wall around it. */
export function clearRect(room, walls) {
  const inset = { left: INNER / 2, right: INNER / 2, top: INNER / 2, bottom: INNER / 2 };
  for (const wall of walls) {
    if (!isOutside(wall)) continue;
    if (wall.b === room.id) inset[wall.axis === 'v' ? 'left' : 'top'] = OUTER / 2;
    if (wall.a === room.id) inset[wall.axis === 'v' ? 'right' : 'bottom'] = OUTER / 2;
  }
  return { x0: room.x + inset.left, y0: room.y + inset.top, x1: room.x + room.w - inset.right, y1: room.y + room.h - inset.bottom };
}

export const areaOf = ({ x0, y0, x1, y1 }) => (x1 - x0) * (y1 - y0);

/** The wall an opening sits in, or undefined. */
export const wallOf = (walls, { axis, c, at }) => walls.find((wall) => wall.axis === axis && wall.c === c && at >= wall.from && at <= wall.to);

/** The rectangle a wall covers on the page, reaching into its corners. */
export function footprint(wall) {
  const half = thickness(wall) / 2;
  return wall.axis === 'v'
    ? { x0: wall.c - half, x1: wall.c + half, y0: wall.from - half, y1: wall.to + half }
    : { x0: wall.from - half, x1: wall.to + half, y0: wall.c - half, y1: wall.c + half };
}

/** The gap an opening makes, a little deeper than its wall. */
export function gap(opening, deep = 5) {
  const half = opening.width / 2;
  return opening.axis === 'v'
    ? { x0: opening.c - deep, x1: opening.c + deep, y0: opening.at - half, y1: opening.at + half }
    : { x0: opening.at - half, x1: opening.at + half, y0: opening.c - deep, y1: opening.c + deep };
}
