import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIEFS } from '../src/content/briefs.js';
import { PLACES } from '../src/content/places.js';
import { check } from '../src/core/checks.js';
import { addItem, addOpening, addRoom, changeRoom, flipOpening, moveItem, moveWall, removeItem, resizeOpening, turnItem } from '../src/core/edit.js';
import { DAYS, sunHours } from '../src/core/sun.js';
import { wallOf, wallsOf } from '../src/core/walls.js';

const brief = (id) => BRIEFS.find((one) => one.id === id);

/** Which goals are met, worked out the way the page does it. */
function goals({ goals: list, month = 5, city = 'nyc' }, plan) {
  const hours = sunHours(plan, DAYS[month], PLACES.find(({ id }) => id === city).latitude);
  const report = check(plan);
  return { met: list.map(({ ok }) => ok({ plan, report, hours })), wrong: report.results.filter(({ ok }) => !ok).map(({ id, text }) => `${id}: ${text}`) };
}
const solved = (one, plan) => {
  const { met, wrong } = goals(one, plan);
  assert.deepEqual([met, wrong], [one.goals.map(() => true), []]);
};
const item = (plan, kind) => plan.items.find((one) => one.kind === kind).id;
const wall = (plan, test) => wallsOf(plan.rooms).find(test);

test('no challenge starts solved', () => {
  for (const one of BRIEFS) assert.ok(goals(one, one.start()).met.includes(false), one.name);
});

test('Fix This House starts with the seven failing checks it promises, and each can be fixed', () => {
  const one = brief('fix');
  let plan = one.start();
  assert.equal(goals(one, plan).wrong.length, 7);
  assert.match(one.text, /Seven/);
  plan = removeItem(plan, plan.items.findLast(({ kind }) => kind === 'plant').id);
  const front = plan.openings.find(({ kind, axis }) => kind === 'door' && axis === 'v');
  plan = resizeOpening(plan, front.id, { width: 36 });
  const hall = wall(plan, ({ axis, a, b }) => axis === 'h' && a === 'r5' && b === 'r6');
  plan = addOpening(plan, hall, 'door', 18 * 12);
  while (goals(one, plan).wrong.some((text) => text.startsWith('furniture: A door'))) plan = flipOpening(plan, plan.openings.at(-1).id);
  for (const { id, kind } of plan.openings) if (kind === 'window' && wallOf(wallsOf(plan.rooms), plan.openings.find((o) => o.id === id)).a === 'r6') plan = resizeOpening(plan, id, { width: 60, sill: 36 });
  const fridge = item(plan, 'fridge');
  while (plan.items.find(({ id }) => id === fridge).turn) plan = turnItem(plan, fridge);
  plan = moveItem(plan, fridge, 9.83 * 12, 1.46 * 12);
  solved(one, plan);
});

test('Winter Sun can be solved with glass on the south side', () => {
  const one = brief('sun');
  let plan = one.start();
  // The page is turned: south is on the left.
  const south = wall(plan, ({ axis, a, b }) => axis === 'v' && !a && b === 'r2');
  plan = addOpening(plan, south, 'slider', 18 * 12);
  solved(one, plan);
});

test('Tiny Home can be solved', () => {
  const one = brief('tiny');
  let plan = one.start();
  plan = moveWall(plan, wall(plan, ({ axis, a, b }) => axis === 'h' && a === 'r3' && !b), -72);
  for (const kind of ['bistro', 'coffee', 'rug', 'plant', 'nightstand']) plan = removeItem(plan, item(plan, kind));
  plan = addItem(removeItem(plan, item(plan, 'bed')), 'twin', 16 * 12, 14.4 * 12);
  plan = turnItem(plan, item(plan, 'twin'));
  plan = moveItem(plan, item(plan, 'twin'), 16 * 12, 14.1 * 12);
  solved(one, plan);
});

test('A Third Bedroom can be solved', () => {
  const one = brief('three');
  let plan = one.start();
  const end = wall(plan, ({ axis, a, b }) => axis === 'v' && a === 'r5' && !b);
  plan = addRoom(plan, end);
  const { id } = plan.rooms.at(-1);
  plan = moveWall(plan, wall(plan, ({ axis, a, b }) => axis === 'h' && a === id && !b), 66);
  plan = changeRoom(plan, id, { type: 'bedroom' });
  plan = addOpening(plan, wall(plan, ({ axis, a, b }) => axis === 'v' && a === id && !b), 'window', 15 * 12);
  const room = plan.rooms.at(-1);
  plan = addItem(plan, 'twin', room.x + room.w - 24, room.y + room.h - 44);
  solved(one, plan);
});
