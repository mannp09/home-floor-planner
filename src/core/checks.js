// What an architect looks for first. Each check says what is wrong and where.
// The numbers come from the 2021 International Residential Code, a model that most
// US states start from. The section is given with each one.

import { CATALOG, rectOf } from '../content/catalog.js';
import { ROOMS } from '../content/rooms.js';
import { Grid } from './paths.js';
import { HEAD, WALL, area, length } from './units.js';
import { areaOf, clearRect, footprint, isOutside, roomAt, wallOf, wallsOf } from './walls.js';

const FOOT2 = 144;
export const LEAST_AREA = 70 * FOOT2;
export const LEAST_SIDE = 84;
export const LEAST_GLASS = 0.08;
export const LEAST_HALL = 36;
export const LEAST_DOOR = 32;
// On the ground floor. Higher up it is 5.7 square feet.
export const ESCAPE = { area: 5 * FOOT2, width: 20, height: 24, sill: 44 };

export const nameOf = (room) => ROOMS[room.type].name;

/** What to call each room: numbered when there is more than one of its kind. */
export function namesOf(plan) {
  const count = {};
  const seen = {};
  for (const { type } of plan.rooms) count[type] = (count[type] ?? 0) + 1;
  return Object.fromEntries(plan.rooms.map((room) => {
    seen[room.type] = (seen[room.type] ?? 0) + 1;
    return [room.id, count[room.type] > 1 ? `${nameOf(room)} ${seen[room.type]}` : nameOf(room)];
  }));
}

const HINGED = 36; // a hinged door this wide opens about 32 inches clear

/** The front door: a wide hinged one if there is one, then any hinged door, then a glass one. */
export function frontDoor(plan, walls = wallsOf(plan.rooms)) {
  const outside = plan.openings.filter((one) => {
    const wall = wallOf(walls, one);
    return wall && isOutside(wall) && one.kind !== 'window';
  });
  return outside.find(({ kind, width }) => kind === 'door' && width >= HINGED) ?? outside.find(({ kind }) => kind === 'door') ?? outside[0] ?? null;
}

/** A point `out` inches in front of an opening, on the garden side of an outside one. */
export function doorstep(plan, opening, out, walls = wallsOf(plan.rooms)) {
  const sign = (wallOf(walls, opening).a ? 1 : -1) * out;
  return opening.axis === 'v' ? { x: opening.c + sign, y: opening.at } : { x: opening.at, y: opening.c + sign };
}

const panes = (plan, walls, room) => plan.openings.filter((one) => {
  const wall = wallOf(walls, one);
  return (one.kind === 'window' || one.kind === 'slider') && wall && isOutside(wall) && (wall.a ?? wall.b) === room.id;
});

export const glassArea = (one) => one.width * (HEAD - one.sill);

/** Rooms that share air and light through a wide opening count as one, the way the code allows. */
function groups(plan, walls, clear) {
  const parent = Object.fromEntries(plan.rooms.map(({ id }) => [id, id]));
  const root = (id) => (parent[id] === id ? id : root(parent[id]));
  for (const one of plan.openings) {
    const wall = wallOf(walls, one);
    if (one.kind !== 'open' || !wall?.a || !wall.b) continue;
    // R303.2: half of the shared wall is open, with at least 25 square feet and a tenth of the floor.
    const hole = one.width * HEAD;
    const floor = Math.max(areaOf(clear[wall.a]), areaOf(clear[wall.b]));
    if (hole >= ((wall.to - wall.from) * WALL) / 2 && hole >= 25 * FOOT2 && hole >= floor / 10) parent[root(wall.a)] = root(wall.b);
  }
  return root;
}

const cross = (p, q, slack = 1) => p.x0 < q.x1 - slack && q.x0 < p.x1 - slack && p.y0 < q.y1 - slack && q.y0 < p.y1 - slack;

/** The square a hinged door sweeps, or null for one that does not swing. */
export function sweep(opening, wall) {
  if (opening.kind !== 'door') return null;
  const { axis, c, at, width, flip } = opening;
  // An outside door always opens in.
  const side = isOutside(wall) ? (wall.a ? -1 : 1) : flip & 2 ? 1 : -1;
  const [p0, p1] = side > 0 ? [c + 3, c + width] : [c - width, c - 3];
  const [q0, q1] = [at - width / 2, at + width / 2];
  return axis === 'v' ? { x0: p0, x1: p1, y0: q0, y1: q1 } : { x0: q0, x1: q1, y0: p0, y1: p1 };
}

/** Is any part of a rectangle inside the quarter circle of a door? */
function inSwing(rect, square, { axis, flip }, side) {
  const end = flip & 1 ? 1 : 0; // which end the hinge is on
  const hx = axis === 'v' ? (side > 0 ? square.x0 : square.x1) : end ? square.x1 : square.x0;
  const hy = axis === 'v' ? (end ? square.y1 : square.y0) : side > 0 ? square.y0 : square.y1;
  const r = Math.max(square.x1 - square.x0, square.y1 - square.y0);
  if (!cross(rect, square, 2)) return false;
  const x = Math.min(Math.max(hx, rect.x0), rect.x1);
  const y = Math.min(Math.max(hy, rect.y0), rect.y1);
  return Math.hypot(x - hx, y - hy) < r - 2;
}

const list = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * @returns {Array<{id, title, ok, text, rooms, items, openings, rule, skip}>} `rooms`, `items` and `openings` are the ids at fault.
 */
export function check(plan, metric = false) {
  const walls = wallsOf(plan.rooms);
  const size = (inches) => length(inches, metric);
  const clear = Object.fromEntries(plan.rooms.map((room) => [room.id, clearRect(room, walls)]));
  const kind = (room) => ROOMS[room.type];
  const names = namesOf(plan);
  const called = (room) => names[room.id];
  const named = (rooms) => list(rooms.map(called));
  const inches = (value) => (metric ? size(value) : `${value}″`);
  const results = [];
  const say = (id, title, rule, faults, good, { rooms = [], items = [], openings = [], skip = false } = {}) => {
    results.push({ id, title, rule, ok: faults.length === 0, text: faults[0] ?? good, more: Math.max(0, faults.length - 1), rooms, items, openings, skip });
  };

  // ------------------------------------------------------------- ways in
  const door = frontDoor(plan, walls);
  const entrance = !door ? 'There is no way in. Add a door to an outside wall.'
    : door.kind !== 'door' ? 'A sliding door does not count as the way out. Add a hinged door to an outside wall.'
      : door.width < HINGED ? `The front door is ${inches(door.width)} wide. It takes ${inches(HINGED)} to open ${inches(LEAST_DOOR)} clear.` : null;
  say('door', 'Front Door', 'R311.2', entrance ? [entrance] : [], 'Wide enough for a sofa and a wheelchair.', { openings: door && entrance ? [door.id] : [] });

  const grid = new Grid(plan);
  const step = door && doorstep(plan, door, 24, walls);
  const reach = door ? grid.distances(grid.nearest(step.x, step.y, 24)) : null;
  const closest = {};
  if (reach) {
    for (let cell = 0; cell < reach.length; cell++) {
      if (reach[cell] === Infinity) continue;
      const { x, y } = grid.point(cell);
      const room = roomAt(plan.rooms, x, y);
      if (!room) continue;
      const own = clear[room.id];
      // Past the doorway: half a step into the room.
      if (x < own.x0 + 12 || x > own.x1 - 12 || y < own.y0 + 12 || y > own.y1 - 12) continue;
      closest[room.id] = Math.min(closest[room.id] ?? Infinity, reach[cell]);
    }
  }
  const cut = door ? plan.rooms.filter(({ id }) => closest[id] === undefined) : [];
  say('reach', 'Every Room Can Be Reached', null, cut.length ? [`You cannot walk to the ${named(cut)}.`] : door ? [] : ['Nobody can get in yet.'], 'You can walk from the front door to every room.', { rooms: cut.map(({ id }) => id) });

  // ---------------------------------------------------------------- size
  const living = plan.rooms.filter((room) => kind(room).living);
  const tight = living.filter((room) => !kind(room).kitchen).map((room) => {
    const box = clear[room.id];
    const side = Math.min(box.x1 - box.x0, box.y1 - box.y0);
    if (areaOf(box) < LEAST_AREA) return { room, text: `The ${called(room)} is ${area(areaOf(box), metric)}. It needs ${area(LEAST_AREA, metric)}.` };
    return side < LEAST_SIDE ? { room, text: `The ${called(room)} is ${size(side)} across. It needs ${size(LEAST_SIDE)}.` } : null;
  }).filter(Boolean);
  say('size', 'Room Size', 'R304', tight.map(({ text }) => text), 'Every living space is big enough.', { rooms: tight.map(({ room }) => room.id) });

  const halls = plan.rooms.filter((room) => kind(room).hall);
  const narrow = halls.map((room) => ({ room, side: Math.min(clear[room.id].x1 - clear[room.id].x0, clear[room.id].y1 - clear[room.id].y0) })).filter(({ side }) => side < LEAST_HALL - 0.01);
  say('hall', 'Hall Width', 'R311.6', narrow.map(({ room, side }) => `The ${called(room)} is ${size(side)} wide. It needs ${size(LEAST_HALL)}.`), halls.length ? 'Halls are wide enough.' : 'No halls to check.', { rooms: narrow.map(({ room }) => room.id), skip: !halls.length });

  // --------------------------------------------------------------- light
  const root = groups(plan, walls, clear);
  const light = {};
  for (const room of living) {
    const own = (light[root(room.id)] ??= { floor: 0, glass: 0, rooms: [] });
    own.floor += areaOf(clear[room.id]);
    own.rooms.push(room);
  }
  for (const room of plan.rooms) {
    const own = light[root(room.id)];
    if (own) own.glass += panes(plan, walls, room).reduce((sum, one) => sum + glassArea(one), 0);
  }
  const dark = Object.values(light).filter(({ floor, glass }) => glass < floor * LEAST_GLASS);
  say('light', 'Daylight', 'R303.1', dark.map(({ rooms, floor, glass }) => `The ${named(rooms)} ${rooms.length > 1 ? 'have' : 'has'} glass worth ${(Math.floor((glass / floor) * 1000) / 10).toFixed(1)}% of the floor. Code asks for 8%.`), 'Every living space has enough window.', { rooms: dark.flatMap(({ rooms }) => rooms.map(({ id }) => id)) });

  const sleeping = plan.rooms.filter((room) => kind(room).sleeping);
  const trapped = sleeping.filter((room) => {
    const outs = panes(plan, walls, room).some((one) => one.kind === 'slider' || (one.sill <= ESCAPE.sill && one.width - 4 >= ESCAPE.width && HEAD - one.sill - 4 >= ESCAPE.height && (one.width - 4) * (HEAD - one.sill - 4) >= ESCAPE.area));
    const doors = plan.openings.some((one) => one.kind === 'door' && [wallOf(walls, one)].some((wall) => wall && isOutside(wall) && (wall.a ?? wall.b) === room.id));
    return !outs && !doors;
  });
  say('escape', 'A Way Out Of Bedrooms', 'R310', trapped.map((room) => `The ${called(room)} has no window big enough to climb out of in a fire.`), sleeping.length ? 'Every bedroom has a second way out.' : 'No bedrooms to check.', { rooms: trapped.map(({ id }) => id), skip: !sleeping.length });

  // ------------------------------------------------------------- privacy
  const links = (skip) => {
    const seen = new Set();
    const start = door && (wallOf(walls, door).a ?? wallOf(walls, door).b);
    const line = start && start !== skip ? [start] : [];
    while (line.length) {
      const id = line.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      for (const one of plan.openings) {
        const wall = one.kind === 'window' ? null : wallOf(walls, one);
        if (!wall?.a || !wall.b || (wall.a !== id && wall.b !== id)) continue;
        const next = wall.a === id ? wall.b : wall.a;
        if (next !== skip) line.push(next);
      }
    }
    return seen;
  };
  const past = [];
  for (const room of sleeping) {
    if (kind(room).kitchen || room.type === 'studio') continue;
    const seen = links(room.id);
    for (const other of plan.rooms) {
      // A bedroom may keep its own bath and closet to itself.
      if (other === room || ['bath', 'closet'].includes(other.type) || closest[other.id] === undefined || seen.has(other.id)) continue;
      past.push({ room: other, text: `The only way to the ${called(other)} is through a bedroom.` });
    }
  }
  const baths = plan.rooms.filter(({ type }) => type === 'bath');
  const guest = baths.some((bath) => sleeping.filter(({ type }) => type === 'bedroom').every((room) => links(room.id).has(bath.id)));
  if (baths.length && door && !guest) past.push({ room: baths[0], text: 'A guest has to walk through a bedroom to find a bath.' });
  say('privacy', 'Privacy', null, past.map(({ text }) => text), 'Nobody walks through a bedroom to get somewhere else.', { rooms: past.map(({ room }) => room.id) });

  // ----------------------------------------------------------- furniture
  const solid = plan.items.filter((item) => !CATALOG[item.kind].walk);
  const rects = new Map(solid.map((item) => [item, rectOf(item)]));
  const clash = [];
  solid.forEach((item, i) => solid.slice(i + 1).forEach((other) => {
    if (cross(rects.get(item), rects.get(other))) clash.push([item, other]);
  }));
  for (const item of solid) {
    const room = roomAt(plan.rooms, item.x, item.y);
    const box = rects.get(item);
    if (room && (box.x0 < clear[room.id].x0 - 1 || box.x1 > clear[room.id].x1 + 1 || box.y0 < clear[room.id].y0 - 1 || box.y1 > clear[room.id].y1 + 1)) clash.push([item, null]);
  }
  const jammed = [];
  const stuck = [];
  for (const one of plan.openings) {
    const wall = wallOf(walls, one);
    const square = wall && sweep(one, wall);
    if (!square) continue;
    const side = one.axis === 'v' ? Math.sign((square.x0 + square.x1) / 2 - one.c) : Math.sign((square.y0 + square.y1) / 2 - one.c);
    const hit = solid.find((item) => inSwing(rects.get(item), square, one, side));
    if (hit) jammed.push([hit, `A door hits the ${CATALOG[hit.kind].name}.`]);
    if (walls.some((other) => other !== wall && inSwing(footprint(other), square, one, side))) stuck.push(one);
  }
  say('furniture', 'Furniture Fits', null, [...clash.map(([item, other]) => (other ? `The ${CATALOG[item.kind].name} and the ${CATALOG[other.kind].name} overlap.` : `The ${CATALOG[item.kind].name} does not fit.`)), ...jammed.map(([, text]) => text), ...stuck.map(() => 'A door hits a wall before it is open.')], 'Nothing overlaps and every door opens.', { items: [...clash.flat().filter(Boolean), ...jammed.map(([item]) => item)].map(({ id }) => id), openings: stuck.map(({ id }) => id) });

  const toilets = plan.items.filter(({ kind: what }) => what === 'toilet');
  const cramped = toilets.filter((item) => {
    const room = roomAt(plan.rooms, item.x, item.y);
    if (!room) return false;
    const { sides, front, d } = { ...CATALOG.toilet };
    const back = [[0, 1], [-1, 0], [0, -1], [1, 0]][item.turn]; // the way it faces
    const zone = back[0]
      ? { x0: Math.min(item.x, item.x + back[0] * (d / 2 + front)), x1: Math.max(item.x, item.x + back[0] * (d / 2 + front)), y0: item.y - sides, y1: item.y + sides }
      : { x0: item.x - sides, x1: item.x + sides, y0: Math.min(item.y, item.y + back[1] * (d / 2 + front)), y1: Math.max(item.y, item.y + back[1] * (d / 2 + front)) };
    const box = clear[room.id];
    if (zone.x0 < box.x0 - 1 || zone.x1 > box.x1 + 1 || zone.y0 < box.y0 - 1 || zone.y1 > box.y1 + 1) return true;
    return solid.some((other) => other !== item && cross(rects.get(other), zone));
  });
  say('toilet', 'Room At The Toilet', 'R307.1', cramped.length ? [`It needs ${inches(15)} from its middle to each side and ${inches(21)} in front.`] : [], toilets.length ? 'There is room on both sides and in front.' : 'No toilet to check.', { items: cramped.map(({ id }) => id), skip: !toilets.length });

  // -------------------------------------------------------------- kitchen
  const triangle = kitchenTriangle(plan);
  const off = triangle ? triangle.legs.findIndex((leg) => leg < 47 || leg > 109) : -1;
  const lengthOk = triangle && triangle.total <= 312 + 1 && off < 0;
  const side = ['sink to stove', 'stove to fridge', 'fridge to sink'][off];
  say('kitchen', 'Kitchen Triangle', 'NKBA', triangle && !lengthOk ? [side ? `From ${side} is ${size(triangle.legs[off])}. Keep each side between ${size(48)} and ${size(108)}.` : `Sink to stove to fridge is ${size(triangle.total)} around. Keep it under ${size(312)}.`] : [], triangle ? `Sink, stove and fridge are ${size(triangle.total)} around.` : 'Needs a sink, a stove and a fridge.', { items: triangle && !lengthOk ? triangle.items : [], skip: !triangle });

  return { results, closest, light: Object.fromEntries(living.map((room) => [room.id, light[root(room.id)].glass / light[root(room.id)].floor])), front: door };
}

/** The three legs between sink, stove and fridge, measured from the middle of each front. */
export function kitchenTriangle(plan) {
  const three = ['sink', 'stove', 'fridge'].map((kind) => plan.items.find((item) => item.kind === kind));
  if (three.some((item) => !item)) return null;
  const points = three.map(({ kind, x, y, turn }) => {
    const [dx, dy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][turn];
    return { x: x + (dx * CATALOG[kind].d) / 2, y: y + (dy * CATALOG[kind].d) / 2 };
  });
  const legs = points.map((p, i) => Math.hypot(p.x - points[(i + 1) % 3].x, p.y - points[(i + 1) % 3].y));
  return { points, legs, total: legs[0] + legs[1] + legs[2], items: three.map(({ id }) => id) };
}
