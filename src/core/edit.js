// Every change to a plan. Each one takes a plan and returns a new one, or null when
// the change is not possible. Nothing here touches the page.
//
// A plan is { rooms, openings, items, north, roof }.
//   room     { id, type, x, y, w, h }
//   opening  { id, kind, axis, c, at, width, sill, flip }   at is its middle along the wall
//   item     { id, kind, x, y, turn }                       x, y is its middle, turn 0 to 3

import { OPENINGS } from '../content/openings.js';
import { sizeOf } from '../content/catalog.js';
import { GRID, LARGEST, SMALLEST, clamp, snap } from './units.js';
import { clearRect, far, isOutside, near, overlap, roomAt, span, wallOf, wallsOf } from './walls.js';

const CORNER = 5; // an opening stays this far from the end of its wall
const APART = 4; // and this far from the next one

export const newId = (list, letter) => {
  let n = 1;
  const taken = new Set(list.map(({ id }) => id));
  while (taken.has(letter + n)) n++;
  return letter + n;
};

const reaches = (rooms, axis) => Math.max(...rooms.map((room) => far(room, axis))) - Math.min(...rooms.map((room) => near(room, axis)));

const isValid = (rooms) => reaches(rooms, 'v') <= LARGEST && reaches(rooms, 'h') <= LARGEST && rooms.every((room, i) => room.w >= SMALLEST && room.h >= SMALLEST
  && rooms.every((other, k) => k <= i || overlap(span(room, 'v'), span(other, 'v')) <= 0 || overlap(span(room, 'h'), span(other, 'h')) <= 0));

export const roomsAreValid = isValid;

// --------------------------------------------------------------- openings

/** The nearest place to `at` where an opening fits, or null. */
export function fit(wall, width, at, others) {
  const low = wall.from + CORNER + width / 2;
  const high = wall.to - CORNER - width / 2;
  if (low > high) return null;
  const blocks = others
    .filter((o) => o.axis === wall.axis && o.c === wall.c)
    .map((o) => [o.at - (o.width + width) / 2 - APART, o.at + (o.width + width) / 2 + APART]);
  const free = (p) => p >= low && p <= high && blocks.every(([from, to]) => p <= from || p >= to);
  const spots = [clamp(at, low, high), low, high, ...blocks.flat()].filter(free);
  return spots.length ? spots.reduce((best, p) => (Math.abs(p - at) < Math.abs(best - at) ? p : best)) : null;
}

const suits = (kind, wall) => (OPENINGS[kind].only === 'outside' ? isOutside(wall) : OPENINGS[kind].only === 'inside' ? !isOutside(wall) : true);

/** Put every opening back in a wall after the rooms have changed. Those with nowhere to go are dropped. */
function reseat(rooms, openings) {
  const walls = wallsOf(rooms);
  const kept = [];
  for (const opening of openings) {
    const line = walls.filter((wall) => wall.axis === opening.axis && wall.c === opening.c && suits(opening.kind, wall));
    const reach = (wall) => Math.max(wall.from - opening.at, opening.at - wall.to, 0);
    const home = line.filter((wall) => reach(wall) <= opening.width).sort((p, q) => reach(p) - reach(q));
    for (const wall of home) {
      let { width } = opening;
      const room = wall.to - wall.from - 2 * CORNER;
      if (width > room && room >= OPENINGS[opening.kind].least) width = snap(room - 3, GRID);
      const at = fit(wall, width, opening.at, kept);
      if (at === null) continue;
      kept.push({ ...opening, width, at });
      break;
    }
  }
  return kept;
}

export function addOpening(plan, wall, kind, at) {
  if (!suits(kind, wall)) return null;
  const { width, sill, least } = OPENINGS[kind];
  for (const size of [width, snap((width + least) / 2), least]) {
    const spot = fit(wall, size, at, plan.openings);
    if (spot === null) continue;
    const opening = { id: newId(plan.openings, 'o'), kind, axis: wall.axis, c: wall.c, at: spot, width: size, sill, flip: 0 };
    return { ...plan, openings: [...plan.openings, opening] };
  }
  return null;
}

const swap = (list, id, change) => list.map((one) => (one.id === id ? { ...one, ...change } : one));

/** Slide an opening along its wall, or onto another wall of the same line. */
export function moveOpening(plan, id, at) {
  const opening = plan.openings.find((one) => one.id === id);
  const walls = wallsOf(plan.rooms).filter((wall) => wall.axis === opening.axis && wall.c === opening.c && suits(opening.kind, wall));
  const wall = walls.sort((p, q) => Math.abs(clamp(at, p.from, p.to) - at) - Math.abs(clamp(at, q.from, q.to) - at))[0];
  const spot = wall && fit(wall, opening.width, at, plan.openings.filter((one) => one !== opening));
  return spot === null || spot === undefined ? null : { ...plan, openings: swap(plan.openings, id, { at: spot }) };
}

/** The widest an opening can get where it is. */
export function widest(plan, id, step) {
  const { kind, width } = plan.openings.find((one) => one.id === id);
  let most = width;
  while (most + step <= OPENINGS[kind].most && resizeOpening(plan, id, { width: most + step })) most += step;
  return most;
}

export function resizeOpening(plan, id, change) {
  const opening = { ...plan.openings.find((one) => one.id === id), ...change };
  const wall = wallOf(wallsOf(plan.rooms), opening);
  const at = fit(wall, opening.width, opening.at, plan.openings.filter((one) => one.id !== id));
  return at === null ? null : { ...plan, openings: swap(plan.openings, id, { ...change, at }) };
}

export const flipOpening = (plan, id) => ({ ...plan, openings: plan.openings.map((one) => (one.id === id ? { ...one, flip: (one.flip + 1) % 4 } : one)) });

// ------------------------------------------------------------------ walls

/** Every room edge that has to move with this wall, so that no gap opens up. */
export function linked(rooms, wall) {
  const { axis, c } = wall;
  const before = new Set();
  const after = new Set();
  const byId = (id) => rooms.find((room) => room.id === id);
  if (wall.a) before.add(byId(wall.a));
  if (wall.b) after.add(byId(wall.b));
  for (let grew = true; grew;) {
    grew = false;
    for (const room of rooms) {
      const touches = (set) => [...set].some((other) => overlap(span(room, axis), span(other, axis)) > 0);
      if (far(room, axis) === c && !before.has(room) && touches(after)) grew = Boolean(before.add(room));
      if (near(room, axis) === c && !after.has(room) && touches(before)) grew = Boolean(after.add(room));
    }
  }
  return { before: new Set([...before].map(({ id }) => id)), after: new Set([...after].map(({ id }) => id)) };
}

function shifted(rooms, { axis }, { before, after }, by) {
  const [place, size] = axis === 'v' ? ['x', 'w'] : ['y', 'h'];
  return rooms.map((room) => {
    if (before.has(room.id)) return { ...room, [size]: room[size] + by };
    if (after.has(room.id)) return { ...room, [place]: room[place] + by, [size]: room[size] - by };
    return room;
  });
}

/** Move a wall as far toward `by` inches as the rooms allow. */
export function moveWall(plan, wall, by) {
  const links = linked(plan.rooms, wall);
  const goal = snap(by);
  const step = Math.sign(goal) * GRID;
  let gone = 0;
  let { rooms } = plan;
  while (gone !== goal) {
    const next = shifted(plan.rooms, wall, links, gone + step);
    if (!isValid(next)) break;
    rooms = next;
    gone += step;
  }
  if (!gone) return null;
  const { axis, c } = wall;
  const rides = (opening) => {
    if (opening.axis !== axis || opening.c !== c) return false;
    const home = wallOf(wallsOf(plan.rooms), opening);
    return home && (links.before.has(home.a) || links.after.has(home.b));
  };
  const openings = reseat(rooms, plan.openings.map((one) => (rides(one) ? { ...one, c: c + gone } : one)));
  return { ...plan, rooms, openings, items: carry(plan, rooms, wall, links, gone) };
}

/** Furniture against a moving wall goes with it. The rest stays, unless the wall would run it over. */
function carry(plan, rooms, { axis, c }, links, by) {
  const key = axis === 'v' ? 'x' : 'y';
  const walls = wallsOf(rooms);
  return plan.items.map((item) => {
    const home = roomAt(plan.rooms, item.x, item.y);
    if (!home || !(links.before.has(home.id) || links.after.has(home.id))) return item;
    const size = sizeOf(item)[axis === 'v' ? 'w' : 'd'];
    const against = Math.abs(Math.abs(item[key] - c) - size / 2) < 12;
    const moved = against ? { ...item, [key]: item[key] + by } : item;
    return inside(moved, clearRect(rooms.find(({ id }) => id === home.id), walls));
  });
}

// ------------------------------------------------------------------ rooms

export function splitRoom(plan, id, axis) {
  const room = plan.rooms.find((one) => one.id === id);
  const [place, size] = axis === 'v' ? ['x', 'w'] : ['y', 'h'];
  const first = snap(room[size] / 2);
  if (first < SMALLEST || room[size] - first < SMALLEST) return null;
  const second = { ...room, id: newId(plan.rooms, 'r'), type: 'flex', [place]: room[place] + first, [size]: room[size] - first };
  const rooms = [...swap(plan.rooms, id, { [size]: first }), second];
  const walls = wallsOf(rooms);
  const halves = rooms.filter((one) => one.id === id || one.id === second.id);
  const items = plan.items.map((item) => (roomAt([room], item.x, item.y) ? inside(item, clearRect(item[place] < second[place] ? halves[0] : halves[1], walls)) : item));
  const next = { ...plan, rooms, items, openings: reseat(rooms, plan.openings) };
  const wall = walls.find((one) => one.axis === axis && one.a === id && one.b === second.id);
  return addOpening(next, wall, 'door', (wall.from + wall.to) / 2) ?? next;
}

export function removeRoom(plan, id) {
  if (plan.rooms.length < 2) return null;
  const gone = plan.rooms.find((one) => one.id === id);
  const rooms = plan.rooms.filter((one) => one !== gone);
  return { ...plan, rooms, openings: reseat(rooms, plan.openings), items: plan.items.filter((item) => roomAt([gone], item.x, item.y) === null) };
}

/** Build a new room on the far side of an outside wall. */
export function addRoom(plan, wall) {
  if (!isOutside(wall)) return null;
  const id = newId(plan.rooms, 'r');
  for (let deep = 120; deep >= SMALLEST; deep -= GRID) {
    const long = wall.to - wall.from;
    const start = wall.a ? wall.c : wall.c - deep;
    const room = wall.axis === 'v'
      ? { id, type: 'flex', x: start, y: wall.from, w: deep, h: long }
      : { id, type: 'flex', x: wall.from, y: start, w: long, h: deep };
    const rooms = [...plan.rooms, room];
    if (!isValid(rooms)) continue;
    const next = { ...plan, rooms, openings: reseat(rooms, plan.openings) };
    const between = wallsOf(rooms).find((one) => one.axis === wall.axis && one.c === wall.c && one.a && one.b && (one.a === id || one.b === id));
    const has = next.openings.some((one) => one.axis === between.axis && one.c === between.c && one.at > between.from && one.at < between.to);
    return has ? next : addOpening(next, between, 'door', (between.from + between.to) / 2) ?? next;
  }
  return null;
}

export const changeRoom = (plan, id, change) => ({ ...plan, rooms: swap(plan.rooms, id, change) });

// ------------------------------------------------------------------ items

/** Keep an item within a floor. One that is too big sits in the middle. */
export function inside(item, { x0, y0, x1, y1 }) {
  const { w, d } = sizeOf(item);
  const hold = (value, size, low, high) => (high - low < size ? (low + high) / 2 : clamp(value, low + size / 2, high - size / 2));
  return { ...item, x: hold(item.x, w, x0, x1), y: hold(item.y, d, y0, y1) };
}

/** Put an item at a point, inside whichever room that is, snapping its sides to the walls. */
export function placeItem(plan, item, x, y) {
  const room = roomAt(plan.rooms, x, y);
  if (!room) return item;
  const floor = clearRect(room, wallsOf(plan.rooms));
  const { w, d } = sizeOf(item);
  const pull = (value, size, low, high) => {
    if (Math.abs(value - size / 2 - low) < 7) return low + size / 2;
    if (Math.abs(value + size / 2 - high) < 7) return high - size / 2;
    return Math.round(value);
  };
  return inside({ ...item, x: pull(x, w, floor.x0, floor.x1), y: pull(y, d, floor.y0, floor.y1) }, floor);
}

export const moveItem = (plan, id, x, y) => ({ ...plan, items: plan.items.map((item) => (item.id === id ? placeItem(plan, item, x, y) : item)) });

/** Move an item by an exact amount, without the pull of a nearby wall. */
export function nudgeItem(plan, id, dx, dy) {
  const item = plan.items.find((one) => one.id === id);
  const room = roomAt(plan.rooms, item.x, item.y);
  const moved = { ...item, x: item.x + dx, y: item.y + dy };
  return { ...plan, items: plan.items.map((one) => (one === item ? (room ? inside(moved, clearRect(room, wallsOf(plan.rooms))) : moved) : one)) };
}

export function turnItem(plan, id) {
  const item = plan.items.find((one) => one.id === id);
  return { ...plan, items: plan.items.map((one) => (one === item ? placeItem(plan, { ...item, turn: (item.turn + 1) % 4 }, item.x, item.y) : one)) };
}

export function addItem(plan, kind, x, y) {
  const item = placeItem(plan, { id: newId(plan.items, 'i'), kind, x, y, turn: 0 }, x, y);
  return { ...plan, items: [...plan.items, item] };
}

const without = (list, id) => list.filter((one) => one.id !== id);

export const removeOpening = (plan, id) => ({ ...plan, openings: without(plan.openings, id) });
export const removeItem = (plan, id) => ({ ...plan, items: without(plan.items, id) });
