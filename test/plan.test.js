import test from 'node:test';
import assert from 'node:assert/strict';
import { HOMES } from '../src/content/homes.js';
import { CATALOG, rectOf } from '../src/content/catalog.js';
import { OPENINGS } from '../src/content/openings.js';
import * as edit from '../src/core/edit.js';
import { readPlan, writePlan } from '../src/core/link.js';
import { History } from '../src/core/history.js';
import { eachFace, wallBoxes } from '../src/core/solid.js';
import { roofOf, EAVES, PITCH } from '../src/core/roof.js';
import { HEAD, SMALLEST, WALL, area, clock, length } from '../src/core/units.js';
import { areaOf, clearRect, isOutside, roomAt, thickness, wallOf, wallsOf } from '../src/core/walls.js';

const home = (id) => HOMES.find((one) => one.id === id).plan;

function random(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** Everything that has to be true of any plan, however it was edited. */
function sound(plan, note = '') {
  assert.ok(edit.roomsAreValid(plan.rooms), `rooms ${note}`);
  const walls = wallsOf(plan.rooms);
  for (const one of plan.openings) {
    const wall = wallOf(walls, one);
    assert.ok(wall, `an opening is in a wall ${note}`);
    assert.ok(one.at - one.width / 2 >= wall.from && one.at + one.width / 2 <= wall.to, `an opening is inside its wall ${note}`);
    const { only, least, most } = OPENINGS[one.kind];
    if (only) assert.equal(isOutside(wall), only === 'outside', `${one.kind} is in the right kind of wall ${note}`);
    assert.ok(one.width >= least && one.width <= most, `width ${note}`);
    for (const other of plan.openings) {
      if (other === one || other.axis !== one.axis || other.c !== one.c) continue;
      assert.ok(Math.abs(other.at - one.at) >= (other.width + one.width) / 2, `openings do not overlap ${note}`);
    }
  }
  for (const item of plan.items) assert.ok(roomAt(plan.rooms, item.x, item.y), `the ${item.kind} is in a room ${note}`);
  for (const list of [plan.rooms, plan.openings, plan.items]) assert.equal(new Set(list.map(({ id }) => id)).size, list.length, `ids ${note}`);
}

test('every starting home is sound', () => HOMES.forEach(({ name, plan }) => sound(plan, name)));

test('walls: two rooms share one, and every edge is covered once', () => {
  for (const { plan } of HOMES) {
    const walls = wallsOf(plan.rooms);
    const around = plan.rooms.reduce((sum, { w, h }) => sum + 2 * (w + h), 0);
    const covered = walls.reduce((sum, wall) => sum + (wall.to - wall.from) * (isOutside(wall) ? 1 : 2), 0);
    assert.equal(covered, around);
  }
});

test('clear floor is the room less half of each wall', () => {
  const rooms = [{ id: 'a', type: 'living', x: 0, y: 0, w: 120, h: 120 }, { id: 'b', type: 'living', x: 120, y: 0, w: 120, h: 120 }];
  const walls = wallsOf(rooms);
  assert.deepEqual(clearRect(rooms[0], walls), { x0: 3, y0: 3, x1: 117.75, y1: 117 });
  assert.equal(walls.length, 7);
  assert.equal(walls.filter((wall) => !isOutside(wall)).length, 1);
});

test('moving a wall changes both rooms and leaves no gap', () => {
  const plan = home('two');
  const wall = wallsOf(plan.rooms).find((one) => one.axis === 'v' && one.c === 26 * 12 && one.a && one.b);
  const next = edit.moveWall(plan, wall, 25);
  sound(next);
  const total = (p) => p.rooms.reduce((sum, { w, h }) => sum + w * h, 0);
  assert.equal(total(next), total(plan));
  assert.equal(next.rooms.find(({ id }) => id === wall.a).w, 8 * 12 + 24);
});

test('a wall stops before a room gets too thin, and before it runs into another room', () => {
  const plan = home('two');
  const wall = wallsOf(plan.rooms).find((one) => one.axis === 'v' && one.c === 26 * 12 && one.a && one.b);
  const next = edit.moveWall(plan, wall, -2000);
  assert.equal(next.rooms.find(({ id }) => id === wall.a).w, SMALLEST);
  const court = home('court');
  const glass = wallsOf(court.rooms).find((one) => one.axis === 'v' && one.c === 15 * 12 && one.a && !one.b && one.from === 14 * 12);
  sound(edit.moveWall(court, glass, 5000));
});

test('furniture against a wall goes with it', () => {
  const plan = home('two');
  const bed = plan.items.find(({ kind }) => kind === 'bed');
  const wall = wallsOf(plan.rooms).find((one) => one.axis === 'v' && one.c === 40 * 12 && one.from === 0);
  const next = edit.moveWall(plan, wall, 24);
  assert.equal(next.items.find(({ id }) => id === bed.id).x, bed.x + 24);
});

test('a thousand random edits never break a plan', () => {
  const pick = random(7);
  const any = (list) => list[Math.floor(pick() * list.length)];
  for (const { name, plan: first } of HOMES) {
    let plan = first;
    for (let n = 0; n < 200; n++) {
      const walls = wallsOf(plan.rooms);
      const wall = any(walls);
      const room = any(plan.rooms);
      const opening = any(plan.openings);
      const item = any(plan.items);
      const spot = [pick() * 700, pick() * 500];
      const next = [
        () => edit.moveWall(plan, wall, (pick() - 0.5) * 200),
        () => edit.addOpening(plan, wall, any(Object.keys(OPENINGS)), wall.from + pick() * (wall.to - wall.from)),
        () => opening && edit.moveOpening(plan, opening.id, pick() * 700),
        () => opening && edit.resizeOpening(plan, opening.id, { width: OPENINGS[opening.kind].least }),
        () => opening && edit.flipOpening(plan, opening.id),
        () => edit.splitRoom(plan, room.id, any(['v', 'h'])),
        () => plan.rooms.length > 4 && edit.removeRoom(plan, room.id),
        () => plan.rooms.length < 16 && edit.addRoom(plan, wall),
        () => item && edit.moveItem(plan, item.id, ...spot),
        () => item && edit.turnItem(plan, item.id),
        () => edit.addItem(plan, any(Object.keys(CATALOG)), room.x + room.w / 2, room.y + room.h / 2),
      ][Math.floor(pick() * 11)]();
      if (!next) continue;
      sound(next, `${name}, edit ${n}`);
      plan = next;
    }
  }
});

test('nothing changes a plan in place', () => {
  const plan = home('one');
  const before = JSON.stringify(plan);
  const walls = wallsOf(plan.rooms);
  edit.moveWall(plan, walls[3], 30);
  edit.splitRoom(plan, 'r2', 'v');
  edit.addRoom(plan, walls.find(isOutside));
  edit.turnItem(plan, 'i1');
  assert.equal(JSON.stringify(plan), before);
});

test('every outside wall of every home can be pushed out, on all four sides', () => {
  for (const { name, plan } of HOMES) {
    for (const wall of wallsOf(plan.rooms).filter(isOutside)) {
      const out = wall.a ? 24 : -24;
      const next = edit.moveWall(plan, wall, out);
      // Only a wing of the same house can be in the way.
      if (next) sound(next, name);
      const grown = edit.addRoom(plan, wall);
      assert.ok(grown, `${name}: a room fits outside ${wall.axis} ${wall.c}`);
      sound(grown, name);
      const back = readPlan(writePlan(grown));
      assert.equal(back.rooms.length, grown.rooms.length);
      assert.equal(back.openings.length, grown.openings.length);
      assert.equal(back.items.length, grown.items.length);
      sound(back, name);
    }
    const left = wallsOf(plan.rooms).find((wall) => wall.axis === 'v' && wall.c === 0);
    assert.equal(edit.moveWall(plan, left, -60).rooms.find(({ id }) => id === left.b).x, -60);
  }
});

test('arrow keys can take furniture off a wall, but not through it', () => {
  const plan = home('two');
  const dresser = plan.items.find(({ kind }) => kind === 'dresser');
  const y = (p) => p.items.find(({ id }) => id === dresser.id).y;
  assert.equal(y(edit.nudgeItem(plan, dresser.id, 0, -1)), dresser.y - 1);
  assert.equal(y(edit.nudgeItem(plan, dresser.id, 0, 1)), dresser.y);
});

test('the widest an opening can get is a size it can really have', () => {
  for (const { plan } of HOMES) {
    for (const one of plan.openings) {
      const step = one.kind === 'door' ? 2 : 6;
      const most = edit.widest(plan, one.id, step);
      assert.ok(most >= one.width && most <= Math.max(one.width, OPENINGS[one.kind].most));
      assert.ok(edit.resizeOpening(plan, one.id, { width: most }));
    }
  }
});

test('a home survives its address, and nonsense does not get in', () => {
  for (const { plan } of HOMES) {
    const back = readPlan(writePlan(plan));
    assert.deepEqual(back.rooms, plan.rooms);
    assert.deepEqual(back.openings, plan.openings);
    back.items.forEach((item, i) => {
      assert.equal(item.kind, plan.items[i].kind);
      assert.ok(Math.hypot(item.x - plan.items[i].x, item.y - plan.items[i].y) < 0.3);
    });
  }
  for (const text of ['', 'r=', 'r=1.2.3', 'r=<script>', 'r=1.0.0.a.a_1.0.0.a.a', 'r=99.0.0.a.a', `r=${'1.0.0.a.a_'.repeat(500)}`, 'r=1.0.0.zzzzzz.a', '%E0%A4%A']) assert.equal(readPlan(text), null, text.slice(0, 30));
  const odd = readPlan('r=0.0.0.k.k&o=1.0.0.5k.zzz.10.0_9.0.0.1.1.1.1&i=zz.1.1.0_0.zzz.zzz.0&n=banana&f=7');
  assert.deepEqual([odd.openings, odd.items, odd.north, odd.roof], [[], [], 0, 'hip']);
});

test('the walls are one closed solid: every edge is used as often one way as the other', () => {
  for (const { plan } of HOMES) {
    const edges = new Map();
    let volume = 0;
    eachFace(wallBoxes(plan), (corners, normal) => {
      corners.forEach((p, i) => {
        const q = corners[(i + 1) % 4];
        const key = `${p}|${q}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      });
      const [a, b, , d] = corners;
      const side = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      volume += ((normal[0] * a[0] + normal[1] * a[1] + normal[2] * a[2]) * side(a, b) * side(a, d)) / 3;
    });
    // The floor of the solid is left open, so only edges above it have to pair up.
    for (const [key, count] of edges) {
      const [p, q] = key.split('|');
      if (p.endsWith(',0') && q.endsWith(',0')) continue;
      assert.equal(edges.get(`${q}|${p}`), count, key);
    }
    const walls = wallsOf(plan.rooms);
    const rough = walls.reduce((sum, wall) => sum + (wall.to - wall.from) * thickness(wall) * WALL, 0)
      - plan.openings.reduce((sum, one) => sum + one.width * (HEAD - one.sill) * thickness(wallOf(walls, one)), 0);
    assert.ok(Math.abs(volume / rough - 1) < 0.03, `${volume / rough}`);
  }
});

test('a hip roof rises from every edge to a ridge along the middle', () => {
  const squares = roofOf([{ x: 120, y: 120, w: 240, h: 120 }]);
  const top = Math.max(...squares.flatMap(({ heights }) => heights));
  assert.ok(Math.abs(top - (60 + EAVES) * PITCH) < 0.01);
  assert.equal(Math.min(...squares.flatMap(({ heights }) => heights)), 0);
  assert.equal(squares.length, (276 / 6) * (156 / 6));
});

test('undo and redo', () => {
  const past = new History('a');
  past.push('b');
  past.push('c');
  assert.equal(past.undo(), 'b');
  past.push('d');
  assert.deepEqual([past.canRedo, past.undo(), past.undo(), past.undo(), past.redo()], [false, 'b', 'a', 'a', 'b']);
  for (let i = 0; i < 300; i++) past.push(i);
  assert.ok(past.list.length <= 81);
  assert.equal(past.now, 299);
});

test('sizes read the way people say them', () => {
  assert.deepEqual([length(126), length(120), length(7), length(125.9), length(100, true)], ['10′ 6″', '10′', '7″', '10′ 6″', '2.54 m']);
  assert.deepEqual([area(144 * 1040), area(144 * 1040, true), clock(0), clock(12), clock(16.5), clock(23.999)], ['1,040 sq ft', '97 m²', '12:00 AM', '12:00 PM', '4:30 PM', '12:00 AM']);
});

test('everything in the catalog fits through the plan code', () => {
  for (const kind of Object.keys(CATALOG)) {
    const plan = edit.addItem(home('family'), kind, 27 * 12, 9 * 12);
    const rect = rectOf(plan.items.at(-1));
    assert.ok(areaOf(rect) > 0);
  }
});
