// The starting homes. Written in feet, because that is how people think about them,
// and turned into inches once. North is up the page and the street is at the bottom.

import { placeItem } from '../core/edit.js';

const FOOT = 12;

/** v and h are walls: door(v, 16, 12) is in the wall that runs down the page at 16 feet, 12 feet down it. */
const cut = (kind, width, sill = 0) => (axis, c, at, { w = width, s = sill, flip = 0 } = {}) => ({ kind, axis, c: c * FOOT, at: Math.round(at * FOOT * 2) / 2, width: w, sill: s, flip });
const door = cut('door', 32);
const front = cut('door', 36);
const open = cut('open', 60);
const glass = cut('slider', 96);
const pane = cut('window', 60, 36);
const [v, h] = ['v', 'h'];

/** An L of counters from the top left corner of a kitchen, with an easy walk between its three stops. */
const kitchen = (x, y) => [
  ['corner', x + 1.29, y + 1.29], ['sink', x + 3.83, y + 1.29], ['counter', x + 6.83, y + 1.29], ['fridge', x + 9.83, y + 1.46],
  ['counter', x + 1.29, y + 3.83, 3], ['stove', x + 1.33, y + 6.58, 3],
];

function build({ rooms, openings, items, north = 0, roof = 'hip' }) {
  const plan = {
    north,
    roof,
    rooms: rooms.map(([type, x, y, w, d], i) => ({ id: `r${i + 1}`, type, x: x * FOOT, y: y * FOOT, w: w * FOOT, h: d * FOOT })),
    openings: openings.map((one, i) => ({ id: `o${i + 1}`, ...one })),
    items: [],
  };
  plan.items = items.map(([kind, x, y, turn = 0], i) => placeItem(plan, { id: `i${i + 1}`, kind, x: x * FOOT, y: y * FOOT, turn }, x * FOOT, y * FOOT));
  return plan;
}

export const HOMES = [
  {
    id: 'two',
    name: 'Two Bedroom',
    plan: build({
      rooms: [
        ['kitchen', 0, 0, 18, 10], ['living', 0, 10, 18, 16], ['bath', 18, 0, 8, 11.5], ['bedroom', 26, 0, 14, 11.5],
        ['hall', 18, 11.5, 22, 3.5], ['entry', 18, 15, 6, 11], ['bedroom', 24, 15, 16, 11],
      ],
      openings: [
        front(h, 26, 21), open(h, 10, 9, { w: 156 }), open(v, 18, 19, { w: 72 }), open(h, 15, 21),
        door(h, 11.5, 21, { w: 30 }), door(h, 11.5, 29), door(h, 15, 27, { flip: 2 }),
        pane(h, 0, 5, { s: 42 }), pane(h, 0, 14.5), glass(v, 0, 18), pane(h, 26, 3, { w: 36, s: 24 }), pane(h, 26, 15, { w: 36, s: 24 }),
        pane(h, 0, 21, { w: 24, s: 54 }), pane(h, 0, 33), pane(v, 40, 5.75, { w: 48 }), pane(v, 40, 20.5), pane(h, 26, 32, { w: 72 }),
      ],
      items: [
        ...kitchen(0, 0), ['dining', 14.5, 5.3],
        ['rug', 9, 17], ['sofa', 9, 12.6], ['coffee', 9, 16.4], ['media', 9, 25.1, 2], ['armchair', 14.3, 17, 1], ['plant', 1.3, 11.4], ['lamp', 4.4, 11.4],
        ['tub', 20.8, 1.6], ['toilet', 24.6, 5, 1], ['vanity', 24.9, 8.3, 1],
        ['bed', 36.3, 5.75, 1], ['nightstand', 39, 2.3, 1], ['nightstand', 39, 9.2, 1], ['wardrobe', 27.3, 4.5, 3],
        ['rug', 33.5, 20.5, 1], ['bed', 36.3, 20.5, 1], ['nightstand', 39, 17, 1], ['nightstand', 39, 24, 1], ['wardrobe', 25.3, 21.5, 3], ['dresser', 31, 25, 2],
      ],
    }),
  },
  {
    id: 'studio',
    name: 'Studio',
    plan: build({
      rooms: [['kitchen', 0, 0, 12, 8], ['bath', 12, 0, 8, 8], ['studio', 0, 8, 20, 14]],
      openings: [
        front(v, 20, 10.2), open(h, 8, 7, { w: 96 }), door(h, 8, 14.5, { w: 30 }),
        pane(h, 0, 5, { s: 42 }), pane(h, 0, 17.5, { w: 24, s: 54 }), glass(h, 22, 4.5, { w: 72 }), pane(h, 22, 16, { s: 30 }), pane(v, 0, 14.5, { w: 48 }),
      ],
      items: [
        ...kitchen(0, 0), ['shower', 14, 1.7], ['toilet', 18.6, 1.9, 1], ['vanity', 18.9, 5.3, 1],
        ['rug', 5, 14.5, 1], ['sofa', 1.8, 14.5, 3], ['coffee', 5.6, 14.5, 1], ['bistro', 9.7, 20.2], ['bed', 16.3, 16.4, 1], ['nightstand', 19, 20, 1], ['plant', 1.3, 9.5],
      ],
    }),
  },
  {
    id: 'one',
    name: 'One Bedroom',
    plan: build({
      rooms: [
        ['kitchen', 0, 0, 16, 8], ['living', 0, 8, 16, 16], ['bath', 16, 0, 8.5, 8], ['closet', 24.5, 0, 5.5, 8],
        ['hall', 16, 8, 14, 4.5], ['bedroom', 16, 12.5, 14, 11.5],
      ],
      openings: [
        front(v, 30, 10.25), open(h, 8, 9.5, { w: 120 }), open(v, 16, 10.25, { w: 42 }),
        door(h, 8, 20.6, { w: 30 }), door(h, 8, 27.2, { w: 30 }), door(h, 12.5, 18, { flip: 2 }),
        pane(h, 0, 5, { s: 42 }), glass(v, 0, 16), pane(h, 24, 2.8, { w: 36, s: 24 }), pane(h, 24, 13.2, { w: 36, s: 24 }),
        pane(h, 0, 21, { w: 24, s: 54 }), pane(v, 30, 18), pane(h, 24, 23),
      ],
      items: [
        ...kitchen(0, 0), ['bistro', 14, 4, 1],
        ['rug', 8, 15.8], ['sofa', 8, 11], ['coffee', 8, 15], ['media', 8, 22.8, 2], ['armchair', 13.6, 15.5, 1], ['bookshelf', 15.3, 20, 1], ['plant', 1.4, 10.2],
        ['tub', 17.6, 3, 3], ['toilet', 23.1, 1.9, 1], ['vanity', 23.4, 5, 1], ['wardrobe', 27.2, 1.3],
        ['bed', 26.3, 18, 1], ['nightstand', 29, 14.4, 1], ['nightstand', 29, 21.6, 1], ['wardrobe', 17.2, 19.8, 3], ['dresser', 22.5, 23, 2],
      ],
    }),
  },
  {
    id: 'family',
    name: 'Family Home',
    plan: build({
      rooms: [
        ['bedroom', 0, 0, 16, 15], ['bath', 0, 15, 9.5, 9], ['closet', 9.5, 15, 6.5, 9], ['office', 0, 24, 16, 10],
        ['living', 16, 0, 22, 19], ['entry', 16, 19, 8, 15], ['kitchen', 24, 19, 14, 15], ['hall', 38, 15, 22, 4],
        ['bedroom', 38, 0, 11, 15], ['bedroom', 49, 0, 11, 15], ['bath', 38, 19, 8, 9], ['laundry', 38, 28, 8, 6], ['bedroom', 46, 19, 14, 15],
      ],
      openings: [
        front(h, 34, 20), open(h, 19, 20, { w: 72 }), open(h, 19, 31, { w: 144 }), door(v, 16, 28), door(v, 16, 12), door(h, 15, 6, { w: 30, flip: 2 }),
        door(h, 15, 12.5, { w: 30, flip: 2 }), open(v, 38, 17, { w: 36 }), door(h, 15, 41), door(h, 15, 52), door(h, 19, 42, { w: 30, flip: 2 }), door(h, 19, 49, { flip: 2 }), door(v, 38, 31, { flip: 2 }),
        pane(h, 0, 8, { w: 72 }), pane(v, 0, 7.5, { w: 48 }), pane(v, 0, 20.5, { w: 30, s: 54 }), pane(v, 0, 29), pane(h, 34, 8, { w: 72, s: 30 }),
        glass(h, 0, 27, { w: 144 }), pane(h, 0, 18.6, { w: 36, s: 24 }), pane(h, 0, 35.4, { w: 36, s: 24 }), pane(h, 34, 29.5, { w: 96, s: 42 }),
        pane(h, 0, 43.5), pane(h, 0, 54.5), pane(v, 60, 7.5, { w: 48 }), pane(v, 60, 26), pane(h, 34, 53, { w: 72 }), pane(h, 34, 42, { w: 30, s: 48 }),
      ],
      items: [
        ['rug', 5, 7.5, 1], ['bed', 3.8, 7.5, 3], ['nightstand', 1, 4, 3], ['nightstand', 1, 11, 3], ['dresser', 15, 5, 1],
        ['tub', 2.9, 22.5, 2], ['toilet', 8.2, 22.4, 1], ['vanity', 1.1, 17.6, 3], ['wardrobe', 12.7, 22.8, 2],
        ['desk', 2.2, 29, 3], ['bookshelf', 5, 24.8], ['bookshelf', 8.1, 24.8], ['plant', 1.4, 32.6], ['armchair', 8, 32, 2],
        ['rug', 21.3, 5.5, 1], ['media', 17, 5.5, 3], ['sofa', 26, 5.5, 1], ['coffee', 22, 5.5, 1], ['armchair', 21.5, 11, 2], ['lamp', 26, 10], ['dining', 33, 9.5], ['plant', 36.6, 1.6],
        ['bookshelf', 16.8, 24, 3], ['plant', 22.9, 32.9],
        ['corner', 25.3, 32.7], ['counter', 25.2, 30.1, 3], ['stove', 25.3, 27.35, 3], ['counter', 25.2, 24.6, 3], ['sink', 27.77, 32.7, 2], ['counter', 30.77, 32.7, 2], ['fridge', 33.77, 32.5, 2], ['island', 31.7, 25.2],
        ['twin', 40, 3.7], ['desk', 46.3, 2.2], ['wardrobe', 47.8, 10, 1], ['twin', 58, 3.7], ['desk', 52, 2.2], ['wardrobe', 50.2, 9, 3],
        ['tub', 40.8, 26.5, 2], ['toilet', 44.6, 23.6, 1], ['vanity', 39.1, 22.9, 3], ['laundry', 44.6, 31, 1],
        ['bed', 56.3, 26, 1], ['nightstand', 59, 22.5, 1], ['nightstand', 59, 29.5, 1], ['wardrobe', 47.2, 29, 3], ['dresser', 53, 33, 2],
      ],
    }),
  },
  {
    id: 'court',
    name: 'Courtyard',
    plan: build({
      roof: 'flat',
      rooms: [
        ['kitchen', 0, 0, 15, 14], ['dining', 0, 14, 15, 12], ['office', 0, 26, 15, 10], ['living', 15, 0, 15, 14],
        ['hall', 30, 0, 4, 36], ['bath', 34, 0, 10, 8], ['bedroom', 34, 8, 10, 12], ['bedroom', 34, 20, 10, 16],
      ],
      openings: [
        front(h, 36, 32), open(v, 30, 7, { w: 96 }), open(v, 15, 7, { w: 96 }), open(h, 14, 7.5, { w: 96 }), door(h, 26, 3, { flip: 2 }),
        door(v, 34, 5.5, { w: 30, flip: 2 }), door(v, 34, 17.7, { flip: 2 }), door(v, 34, 22.6, { flip: 2 }),
        glass(h, 14, 22.5, { w: 120 }), glass(v, 15, 20), pane(v, 30, 20, { w: 72, s: 12 }), pane(v, 30, 29, { w: 72, s: 12 }),
        pane(h, 0, 5, { s: 42 }), pane(h, 0, 22.5, { w: 96 }), pane(v, 0, 20), pane(v, 0, 31.5, { w: 48 }), pane(v, 15, 31, { s: 24 }), pane(h, 36, 7.5, { w: 72 }),
        pane(v, 44, 4, { w: 30, s: 54 }), pane(v, 44, 14), pane(v, 44, 28), pane(h, 36, 39, { w: 72 }),
      ],
      items: [
        ...kitchen(0, 0), ['island', 9.8, 8], ['dining', 7.5, 20], ['desk', 2.2, 31.6, 3], ['bookshelf', 10, 26.8], ['bookshelf', 13.1, 26.8], ['armchair', 12, 33.8, 2],
        ['rug', 22.5, 6.2], ['sofa', 22.5, 2], ['coffee', 22.5, 6], ['armchair', 27, 7, 1], ['plant', 28.7, 1.4], ['lamp', 17.6, 1.2],
        ['tub', 37, 1.6], ['toilet', 42.6, 1.9, 1], ['vanity', 42.9, 5.3, 1],
        ['bed', 40.3, 13.7, 1], ['nightstand', 43, 17.3, 1], ['wardrobe', 37, 9.3],
        ['bed', 40.3, 28, 1], ['nightstand', 43, 24.5, 1], ['nightstand', 43, 31.5, 1], ['wardrobe', 41.2, 21.3], ['dresser', 39, 35, 2],
      ],
    }),
  },
];
