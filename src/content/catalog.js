// Furniture, in inches: width, depth and height with its back to the top of the page.
// `walk` things can be stepped over. `front` is the clear floor it needs to be used.

export const CATALOG = {
  bed: { name: 'Queen Bed', group: 'Bedroom', w: 62, d: 84, h: 44 },
  twin: { name: 'Twin Bed', group: 'Bedroom', w: 40, d: 80, h: 40 },
  nightstand: { name: 'Nightstand', group: 'Bedroom', w: 20, d: 17, h: 24 },
  wardrobe: { name: 'Wardrobe', group: 'Bedroom', w: 60, d: 24, h: 84 },
  dresser: { name: 'Dresser', group: 'Bedroom', w: 56, d: 20, h: 32 },
  sofa: { name: 'Sofa', group: 'Living', w: 86, d: 37, h: 32 },
  armchair: { name: 'Armchair', group: 'Living', w: 33, d: 34, h: 31 },
  coffee: { name: 'Coffee Table', group: 'Living', w: 46, d: 25, h: 15 },
  media: { name: 'TV And Stand', group: 'Living', w: 66, d: 16, h: 54 },
  bookshelf: { name: 'Bookshelf', group: 'Living', w: 36, d: 12, h: 78 },
  rug: { name: 'Rug', group: 'Living', w: 108, d: 78, h: 0.6, walk: true },
  lamp: { name: 'Floor Lamp', group: 'Living', w: 15, d: 15, h: 62 },
  plant: { name: 'Plant', group: 'Living', w: 22, d: 22, h: 58 },
  dining: { name: 'Dining Table', group: 'Dining', w: 74, d: 72, h: 32 },
  bistro: { name: 'Table For Two', group: 'Dining', w: 66, d: 30, h: 32 },
  desk: { name: 'Desk', group: 'Office', w: 54, d: 46, h: 34 },
  counter: { name: 'Counter', group: 'Kitchen', w: 36, d: 25, h: 36 },
  corner: { name: 'Corner Counter', group: 'Kitchen', w: 25, d: 25, h: 36 },
  sink: { name: 'Sink', group: 'Kitchen', w: 36, d: 25, h: 42 },
  stove: { name: 'Stove', group: 'Kitchen', w: 30, d: 26, h: 37 },
  fridge: { name: 'Fridge', group: 'Kitchen', w: 36, d: 29, h: 70 },
  island: { name: 'Island And Stools', group: 'Kitchen', w: 72, d: 48, h: 36 },
  toilet: { name: 'Toilet', group: 'Bath', w: 18, d: 28, h: 30, front: 21, sides: 15 },
  vanity: { name: 'Vanity', group: 'Bath', w: 36, d: 21, h: 72 },
  tub: { name: 'Bathtub', group: 'Bath', w: 60, d: 32, h: 21 },
  shower: { name: 'Shower', group: 'Bath', w: 42, d: 36, h: 80 },
  laundry: { name: 'Washer And Dryer', group: 'Bath', w: 55, d: 31, h: 38 },
};

/** Width and depth on the page once it is turned. */
export function sizeOf({ kind, turn }) {
  const { w, d, h } = CATALOG[kind];
  return turn % 2 ? { w: d, d: w, h } : { w, d, h };
}

export function rectOf(item) {
  const { w, d } = sizeOf(item);
  return { x0: item.x - w / 2, x1: item.x + w / 2, y0: item.y - d / 2, y1: item.y + d / 2 };
}
