// A whole house in a web address. Numbers are kept short, and everything read back is
// checked, because anyone can type an address.

import { CATALOG } from '../content/catalog.js';
import { OPENINGS } from '../content/openings.js';
import { ROOMS } from '../content/rooms.js';
import { roomsAreValid } from './edit.js';
import { GRID, HEAD } from './units.js';
import { isOutside, roomAt, wallOf, wallsOf } from './walls.js';

const TYPES = Object.keys(ROOMS);
const KINDS = Object.keys(OPENINGS);
const THINGS = Object.keys(CATALOG);
const MOST = { rooms: 40, openings: 120, items: 200 };

const pack = (rows) => rows.map((row) => row.map((n) => Math.round(n).toString(36)).join('.')).join('_');

export function writePlan(plan) {
  // Written from its own top left corner, so that every number is positive.
  const [left, top] = [Math.min(...plan.rooms.map(({ x }) => x)), Math.min(...plan.rooms.map(({ y }) => y))];
  return new URLSearchParams({
    n: Math.round(plan.north),
    f: plan.roof === 'flat' ? 1 : 0,
    r: pack(plan.rooms.map(({ type, x, y, w, h }) => [TYPES.indexOf(type), (x - left) / GRID, (y - top) / GRID, w / GRID, h / GRID])),
    o: pack(plan.openings.map(({ kind, axis, c, at, width, sill, flip }) => [KINDS.indexOf(kind), axis === 'v' ? 0 : 1, (c - (axis === 'v' ? left : top)) / GRID, (at - (axis === 'v' ? top : left)) * 2, width, sill, flip])),
    i: pack(plan.items.map(({ kind, x, y, turn }) => [THINGS.indexOf(kind), (x - left) * 4, (y - top) * 4, turn])),
  }).toString();
}

const unpack = (text, size, most) => {
  if (!text) return [];
  const rows = text.split('_');
  if (rows.length > most) return null;
  const numbers = rows.map((row) => row.split('.').map((n) => (/^[0-9a-z]{1,6}$/.test(n) ? parseInt(n, 36) : NaN)));
  return numbers.every((row) => row.length === size && row.every(Number.isFinite)) ? numbers : null;
};

/** @returns a plan, or null when the text is not a house */
export function readPlan(text) {
  const link = new URLSearchParams(String(text).slice(0, 12000));
  const rooms = unpack(link.get('r'), 5, MOST.rooms)?.map(([type, x, y, w, h], i) => ({ id: `r${i + 1}`, type: TYPES[type], x: x * GRID, y: y * GRID, w: w * GRID, h: h * GRID }));
  if (!rooms?.length || rooms.some(({ type }) => !type) || !roomsAreValid(rooms)) return null;
  const walls = wallsOf(rooms);
  const openings = (unpack(link.get('o'), 7, MOST.openings) ?? [])
    .map(([kind, axis, c, at, width, sill, flip], i) => ({ id: `o${i + 1}`, kind: KINDS[kind], axis: axis ? 'h' : 'v', c: c * GRID, at: at / 2, width, sill, flip: flip % 4 }))
    .filter((one) => {
      const wall = one.kind && wallOf(walls, one);
      if (!wall) return false;
      const { least, most, only } = OPENINGS[one.kind];
      if ((only === 'outside' && !isOutside(wall)) || (only === 'inside' && isOutside(wall))) return false;
      return one.width >= least && one.width <= most && one.at - one.width / 2 >= wall.from && one.at + one.width / 2 <= wall.to && one.sill >= 0 && one.sill <= HEAD - 12 && (one.kind === 'window' || one.sill === 0);
    });
  const items = (unpack(link.get('i'), 4, MOST.items) ?? [])
    .map(([kind, x, y, turn], i) => ({ id: `i${i + 1}`, kind: THINGS[kind], x: x / 4, y: y / 4, turn: turn % 4 }))
    .filter(({ kind, x, y }) => kind && roomAt(rooms, x, y));
  const north = Number(link.get('n'));
  return { rooms, openings, items, north: Number.isFinite(north) ? ((north % 360) + 360) % 360 : 0, roof: link.get('f') === '1' ? 'flat' : 'hip' };
}
