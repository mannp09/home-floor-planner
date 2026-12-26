// Four jobs from four clients. A goal is true or false for the plan as it stands.

import { HOMES } from './homes.js';
import { addItem } from '../core/edit.js';
import { areaOf, clearRect, wallsOf } from '../core/walls.js';

const home = (id) => HOMES.find((one) => one.id === id).plan;
const floor = (plan) => {
  const walls = wallsOf(plan.rooms);
  return plan.rooms.reduce((sum, room) => sum + areaOf(clearRect(room, walls)), 0) / 144;
};
const passes = ({ report }) => report.results.every(({ ok }) => ok);
const all = { text: 'Pass every check', ok: passes };
const has = (plan, ...kinds) => kinds.every((kind) => plan.items.some((item) => item.kind === kind));

/** A house with seven failing checks. */
function broken() {
  let plan = home('one');
  plan = {
    ...plan,
    openings: plan.openings
      .filter((one) => !(one.kind === 'door' && one.axis === 'h' && one.c === 150))
      .map((one) => (one.kind === 'door' && one.axis === 'v' ? { ...one, width: 30 } : one))
      .map((one) => (one.kind === 'window' && (one.c === 360 || (one.c === 288 && one.at > 192)) ? { ...one, width: 36, sill: 60 } : one)),
  };
  plan = addItem(plan, 'plant', 256, 22);
  plan = { ...plan, items: plan.items.map((item) => (item.kind === 'fridge' ? { ...item, x: 175, y: 47, turn: 1 } : item)).filter(({ kind }) => kind !== 'bistro') };
  return plan;
}

export const BRIEFS = [
  {
    id: 'fix',
    name: 'Fix This House',
    text: 'The last designer left in a hurry. Seven checks fail. Tap a red one to see where.',
    start: broken,
    goals: [all, { text: 'Keep the bed, the bathroom and the kitchen', ok: ({ plan }) => has(plan, 'bed', 'tub', 'toilet', 'vanity', 'sink', 'stove', 'fridge') }],
    done: 'Every one of these is a real rule, and each has a reason.',
  },
  {
    id: 'sun',
    name: 'Winter Sun',
    text: 'It is December in New York and the living room is gloomy. Get the sun in without spinning the house.',
    start: () => ({ ...home('two'), north: 90, openings: home('two').openings.filter((one) => one.kind !== 'slider') }),
    locks: ['north', 'city', 'month'],
    month: 11,
    city: 'nyc',
    goals: [{ text: '4 hours of sun in the living room on December 21', ok: ({ plan, hours }) => plan.rooms.some((room) => room.type === 'living' && hours[room.id].hours >= 4) }, all],
    done: 'In winter the sun stays low and to the south. Glass that faces it is worth more than glass that does not.',
  },
  {
    id: 'tiny',
    name: 'Tiny Home',
    text: 'Fit a whole life into 300 square feet.',
    start: () => home('studio'),
    goals: [
      { text: '300 sq ft or less', ok: ({ plan }) => floor(plan) <= 300 },
      { text: 'Bed, sofa, shower, toilet, sink, stove and fridge', ok: ({ plan }) => (has(plan, 'bed') || has(plan, 'twin')) && has(plan, 'sofa', 'shower', 'toilet', 'sink', 'stove', 'fridge') },
      all,
    ],
    done: 'Small homes work when one patch of floor does two jobs.',
  },
  {
    id: 'three',
    name: 'A Third Bedroom',
    text: 'A baby is coming. Find room for a third bedroom, and keep the home under 1,150 square feet.',
    start: () => home('two'),
    goals: [
      { text: 'Three bedrooms, each with a bed', ok: ({ plan }) => plan.rooms.filter((room) => room.type === 'bedroom' && plan.items.some((item) => ['bed', 'twin'].includes(item.kind) && item.x > room.x && item.x < room.x + room.w && item.y > room.y && item.y < room.y + room.h)).length >= 3 },
      { text: 'Under 1,150 sq ft', ok: ({ plan }) => floor(plan) < 1150 },
      all,
    ],
    done: 'A bedroom needs four things: 70 square feet, 7 feet across, daylight, and a window you can climb out of.',
  },
];
