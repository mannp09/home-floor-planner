// What can go in a wall. Sizes in inches. `least` and `most` limit the width.

export const OPENINGS = {
  door: { name: 'Door', width: 32, least: 24, most: 42, sill: 0 },
  window: { name: 'Window', width: 48, least: 24, most: 120, sill: 36, only: 'outside' },
  slider: { name: 'Glass Door', width: 72, least: 60, most: 144, sill: 0, only: 'outside' },
  open: { name: 'Opening', width: 60, least: 36, most: 480, sill: 0, only: 'inside' },
};
