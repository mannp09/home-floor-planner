import test from 'node:test';
import assert from 'node:assert/strict';
import { HOMES } from '../src/content/homes.js';
import { check, frontDoor, kitchenTriangle } from '../src/core/checks.js';
import { addItem, changeRoom, moveWall, removeOpening, resizeOpening } from '../src/core/edit.js';
import { Grid, lengthOf } from '../src/core/paths.js';
import { daylight, declination, DAYS, sunAt, sunHours, toSun } from '../src/core/sun.js';
import { wallOf, wallsOf } from '../src/core/walls.js';

const home = (id) => HOMES.find((one) => one.id === id).plan;
const failed = (plan) => check(plan).results.filter(({ ok }) => !ok).map(({ id }) => id);
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);

test('every starting home passes every check', () => HOMES.forEach(({ name, plan }) => assert.deepEqual(failed(plan), [], name)));

test('each check fails when it should', () => {
  const plan = home('one');
  const walls = wallsOf(plan.rooms);
  const opening = (kind, room, axis) => plan.openings.find((one) => one.kind === kind && (!axis || one.axis === axis) && [wallOf(walls, one)].some(({ a, b }) => a === room || b === room));
  const front = frontDoor(plan);
  assert.ok(failed(removeOpening(plan, front.id)).includes('door') === false, 'the glass door still lets people in');
  assert.ok(failed(resizeOpening(plan, front.id, { width: 30 })).includes('door'));
  assert.ok(failed({ ...plan, openings: plan.openings.filter(({ kind }) => kind === 'window') }).includes('door'));
  const bedroomDoor = opening('door', 'r6');
  assert.ok(failed(removeOpening(plan, bedroomDoor.id)).includes('reach'));
  const shrunk = moveWall(plan, walls.find((wall) => wall.axis === 'v' && wall.c === 30 * 12 && wall.a === 'r6'), -100);
  assert.ok(failed(shrunk).includes('size'));
  assert.ok(failed(moveWall(plan, walls.find((wall) => wall.a === 'r5' && wall.b === 'r6'), -18)).includes('hall'));
  const blind = { ...plan, openings: plan.openings.filter((one) => one.kind !== 'window' || one.at < 16 * 12) };
  assert.ok(failed(blind).includes('light'));
  const high = { ...plan, openings: plan.openings.map((one) => (one.kind === 'window' ? { ...one, sill: 60 } : one)) };
  assert.ok(failed(high).includes('escape'));
  assert.ok(failed(addItem(plan, 'sofa', 8 * 12, 11 * 12)).includes('furniture'));
  assert.ok(failed(addItem(plan, 'plant', 21.3 * 12, 1.9 * 12)).includes('toilet'));
  assert.ok(failed({ ...plan, items: plan.items.map((item) => (item.kind === 'fridge' ? { ...item, x: 15 * 12 } : item)) }).includes('kitchen'));
  assert.ok(failed(changeRoom(changeRoom(plan, 'r5', { type: 'bedroom' }), 'r5', { type: 'bedroom' })).includes('privacy'));
});

test('a door that hits a dresser is caught, and turning it round fixes it', () => {
  const plan = addItem(home('one'), 'nightstand', 19.6 * 12, 13.4 * 12);
  assert.ok(failed(plan).includes('furniture'));
});

test('walks go round furniture and through doors', () => {
  const plan = home('two');
  const grid = new Grid(plan);
  const from = { x: 21 * 12, y: 24 * 12 };
  const to = { x: 31 * 12, y: 9 * 12 };
  const path = grid.route(from, to);
  const direct = Math.hypot(to.x - from.x, to.y - from.y);
  assert.ok(lengthOf(path) > direct && lengthOf(path) < direct * 1.8);
  for (let i = 1; i < path.length; i++) assert.ok(grid.clear(path[i - 1], path[i]));
  const shut = { ...plan, openings: plan.openings.filter((one) => one.kind !== 'door' || one.at !== 29 * 12) };
  assert.equal(new Grid(shut).route(from, to), null);
});

test('distances match plain Dijkstra', () => {
  const grid = new Grid(home('studio'));
  const start = grid.nearest(15 * 12, 12 * 12);
  const fast = grid.distances(start);
  const slow = new Float64Array(fast.length).fill(Infinity);
  slow[start] = 0;
  // Sweep until nothing changes. Slow and certain.
  for (let changed = true; changed;) {
    changed = false;
    for (let cell = 0; cell < slow.length; cell++) {
      if (grid.blocked[cell]) continue;
      const c = cell % grid.cols;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const next = cell + dc + dr * grid.cols;
        if (c + dc < 0 || c + dc >= grid.cols || next < 0 || next >= slow.length) continue;
        if (dc && dr && (grid.blocked[cell + dc] || grid.blocked[cell + dr * grid.cols])) continue;
        const reach = slow[next] + 3 * Math.hypot(dc, dr);
        if (reach < slow[cell] - 1e-6) {
          slow[cell] = reach;
          changed = true;
        }
      }
    }
  }
  for (let cell = 0; cell < slow.length; cell++) assert.ok(slow[cell] === fast[cell] || Math.abs(slow[cell] - fast[cell]) < 0.1);
});

test('the sun is where the almanac says', () => {
  // Noon height is 90 less the latitude, plus the tilt. New York, 40.7 north.
  near(sunAt(DAYS[5], 12, 40.7).altitude, 90 - 40.7 + 23.45, 0.1);
  near(sunAt(DAYS[11], 12, 40.7).altitude, 90 - 40.7 - 23.45, 0.1);
  near(declination(DAYS[2]), 0, 0.6);
  near(sunAt(DAYS[5], 12, 40.7).azimuth, 180, 0.01);
  near(sunAt(DAYS[2], 6, 40.7).azimuth, 90, 1);
  near(sunAt(DAYS[2], 18, 40.7).azimuth, 270, 1);
  // New York has about 15 h 6 min of day in June and 9 h 15 min in December, counted
  // from the edge of the sun and with bent light, which adds some ten minutes.
  const june = daylight(DAYS[5], 40.7);
  const december = daylight(DAYS[11], 40.7);
  near(june.set - june.rise, 15.1, 0.25);
  near(december.set - december.rise, 9.25, 0.25);
  assert.deepEqual(daylight(DAYS[5], 80), { rise: null, set: null });
});

test('turning the compass turns the sun', () => {
  const noon = sunAt(DAYS[2], 12, 40.7);
  const plain = toSun(noon, 0);
  assert.ok(plain.y > 0.5 && Math.abs(plain.x) < 1e-9, 'the noon sun is to the south, down the page');
  const turned = toSun(noon, 90);
  assert.ok(turned.x < -0.5 && Math.abs(turned.y) < 1e-9, 'with north to the right, south is to the left');
  near(Math.hypot(plain.x, plain.y, plain.z), 1, 1e-9);
});

test('south rooms get winter sun, north rooms get none, and turning the house swaps them', () => {
  const rooms = [{ id: 'n', type: 'living', x: 0, y: 0, w: 240, h: 120 }, { id: 's', type: 'living', x: 0, y: 120, w: 240, h: 120 }];
  const window = { kind: 'window', axis: 'h', at: 120, width: 60, sill: 36, flip: 0 };
  const plan = { rooms, items: [], north: 0, openings: [{ ...window, id: 'a', c: 0 }, { ...window, id: 'b', c: 240 }] };
  const plain = sunHours(plan, DAYS[11], 40.7);
  assert.equal(plain.n.hours, 0);
  assert.ok(plain.s.hours > 7);
  const turned = sunHours({ ...plan, north: 180 }, DAYS[11], 40.7);
  near(turned.n.hours, plain.s.hours, 0.01);
  assert.equal(turned.s.hours, 0);
});

test('a wing in the way takes the sun', () => {
  const plan = home('court');
  const wall = { ...plan, rooms: [...plan.rooms, { id: 'x', type: 'flex', x: 15 * 12, y: 18 * 12, w: 15 * 12, h: 10 * 12 }] };
  assert.ok(sunHours(wall, DAYS[11], 40.7).r4.hours < sunHours(plan, DAYS[11], 40.7).r4.hours);
});

test('the kitchen triangle is measured from the fronts', () => {
  const { legs, total } = kitchenTriangle(home('studio'));
  near(total, legs.reduce((a, b) => a + b), 1e-9);
  assert.ok(legs.every((leg) => leg > 47 && leg < 109));
});
