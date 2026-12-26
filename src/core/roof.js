// A hip roof over any plan. Its height at a point is the distance to the nearest edge
// of the house, measured square to the walls. That one rule makes the ridges, the hips
// and the valleys, on a rectangle or around a courtyard.

import { GRID } from './units.js';

export const EAVES = 18; // how far the roof reaches past the wall
export const PITCH = 0.42; // rise over run

/**
 * Squares of roof as { x, y, size, heights: [nw, ne, se, sw], flip }.
 * `flip` says which diagonal the fold runs along.
 */
export function roofOf(rooms) {
  const x0 = Math.min(...rooms.map(({ x }) => x)) - EAVES - GRID;
  const y0 = Math.min(...rooms.map(({ y }) => y)) - EAVES - GRID;
  const cols = Math.ceil((Math.max(...rooms.map(({ x, w }) => x + w)) + EAVES + GRID - x0) / GRID);
  const rows = Math.ceil((Math.max(...rooms.map(({ y, h }) => y + h)) + EAVES + GRID - y0) / GRID);
  const inside = new Uint8Array(cols * rows);
  for (const { x, y, w, h } of rooms) {
    for (let r = Math.max(0, (y - EAVES - y0) / GRID); r < (y + h + EAVES - y0) / GRID; r++) {
      inside.fill(1, r * cols + (x - EAVES - x0) / GRID, r * cols + (x + w + EAVES - x0) / GRID);
    }
  }
  // Steps from each corner point to the nearest square outside, counting diagonals as one.
  const wide = cols + 1;
  const far = new Uint16Array(wide * (rows + 1)).fill(9999);
  const open = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows || !inside[r * cols + c];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) if (open(c, r) || open(c - 1, r) || open(c, r - 1) || open(c - 1, r - 1)) far[r * wide + c] = 0;
  const pull = (i, c, r, dc, dr) => {
    if (c + dc >= 0 && c + dc <= cols && r + dr >= 0 && r + dr <= rows) far[i] = Math.min(far[i], far[i + dc + dr * wide] + 1);
  };
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) for (const [dc, dr] of [[-1, 0], [-1, -1], [0, -1], [1, -1]]) pull(r * wide + c, c, r, dc, dr);
  for (let r = rows; r >= 0; r--) for (let c = cols; c >= 0; c--) for (const [dc, dr] of [[1, 0], [1, 1], [0, 1], [-1, 1]]) pull(r * wide + c, c, r, dc, dr);
  const squares = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!inside[r * cols + c]) continue;
      const i = r * wide + c;
      const [nw, ne, se, sw] = [far[i], far[i + 1], far[i + wide + 1], far[i + wide]].map((n) => n * GRID * PITCH);
      // The odd corner out sits at one end of the fold.
      const flip = Math.abs(ne - sw) > Math.abs(nw - se) || (nw === se && ne === sw && nw !== ne);
      squares.push({ x: x0 + c * GRID, y: y0 + r * GRID, size: GRID, heights: [nw, ne, se, sw], flip });
    }
  }
  return squares;
}
