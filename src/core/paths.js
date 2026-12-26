// Where a person can walk. The house is laid on a grid of 3 inch squares, and a square
// is free when a body 18 inches wide fits there.

import { rectOf, CATALOG } from '../content/catalog.js';
import { footprint, gap, wallOf, wallsOf } from './walls.js';

export const CELL = 3;
export const BODY = 9; // half the width of a person
const MARGIN = 96; // the garden around the house

const canPass = ({ kind }) => kind !== 'window';

/** Solid rectangles at body height: walls with their doorways cut out. */
export function barriers(plan) {
  const walls = wallsOf(plan.rooms);
  const solid = [];
  for (const wall of walls) {
    const doors = plan.openings.filter((one) => canPass(one) && wallOf(walls, one) === wall).sort((p, q) => p.at - q.at);
    const box = footprint(wall);
    const [low, high] = wall.axis === 'v' ? ['y0', 'y1'] : ['x0', 'x1'];
    let from = box[low];
    for (const door of doors) {
      solid.push({ ...box, [low]: from, [high]: door.at - door.width / 2 });
      from = door.at + door.width / 2;
    }
    solid.push({ ...box, [low]: from });
  }
  return solid;
}

export const obstacles = (plan) => plan.items.filter(({ kind }) => !CATALOG[kind].walk).map(rectOf);

export class Grid {
  constructor(plan, { furniture = true } = {}) {
    const xs = plan.rooms.flatMap(({ x, w }) => [x, x + w]);
    const ys = plan.rooms.flatMap(({ y, h }) => [y, y + h]);
    this.x = Math.min(...xs) - MARGIN;
    this.y = Math.min(...ys) - MARGIN;
    this.cols = Math.ceil((Math.max(...xs) + MARGIN - this.x) / CELL);
    this.rows = Math.ceil((Math.max(...ys) + MARGIN - this.y) / CELL);
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (const box of barriers(plan)) this.block(box);
    if (furniture) for (const box of obstacles(plan)) this.block(box);
  }

  /** Mark every square whose middle is within a body's reach of a rectangle. */
  block({ x0, y0, x1, y1 }) {
    const c0 = Math.max(0, Math.ceil((x0 - BODY - this.x) / CELL - 0.5));
    const c1 = Math.min(this.cols - 1, Math.floor((x1 + BODY - this.x) / CELL - 0.5));
    const r0 = Math.max(0, Math.ceil((y0 - BODY - this.y) / CELL - 0.5));
    const r1 = Math.min(this.rows - 1, Math.floor((y1 + BODY - this.y) / CELL - 0.5));
    for (let r = r0; r <= r1; r++) {
      const y = this.y + (r + 0.5) * CELL;
      const dy = Math.max(y0 - y, 0, y - y1);
      for (let c = c0; c <= c1; c++) {
        const x = this.x + (c + 0.5) * CELL;
        const dx = Math.max(x0 - x, 0, x - x1);
        if (dx * dx + dy * dy < BODY * BODY) this.blocked[r * this.cols + c] = 1;
      }
    }
  }

  cell(x, y) {
    const c = Math.floor((x - this.x) / CELL);
    const r = Math.floor((y - this.y) / CELL);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c;
  }

  point(cell) {
    return { x: this.x + ((cell % this.cols) + 0.5) * CELL, y: this.y + (Math.floor(cell / this.cols) + 0.5) * CELL };
  }

  /** The free square nearest to a point, within `reach` inches, or -1. `allowed` can narrow the choice. */
  nearest(x, y, reach = 60, allowed = () => true) {
    const start = this.cell(x, y);
    if (start < 0) return -1;
    const cols = Math.ceil(reach / CELL);
    let best = -1;
    let least = Infinity;
    for (let r = -cols; r <= cols; r++) {
      for (let c = -cols; c <= cols; c++) {
        const away = r * r + c * c;
        const cell = this.cell(x + c * CELL, y + r * CELL);
        if (away >= least || away > cols * cols || cell < 0 || this.blocked[cell] || !allowed(this.point(cell))) continue;
        least = away;
        best = cell;
      }
    }
    return best;
  }

  /**
   * Walking distance in inches from one square to every other (Infinity where nobody can go).
   * Steps go eight ways and never cut a corner.
   */
  distances(start) {
    const { cols, blocked } = this;
    const far = new Float64Array(blocked.length).fill(Infinity);
    if (start < 0 || blocked[start]) return far;
    // A queue of rings: every step costs 3 or about 4.24, so four buckets are enough.
    const buckets = Array.from({ length: 4 }, () => []);
    far[start] = 0;
    buckets[0].push(start);
    const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let empty = 0;
    for (let ring = 0; empty < 4; ring++) {
      const bucket = buckets[ring % 4];
      empty = bucket.length ? 0 : empty + 1;
      for (let i = 0; i < bucket.length; i++) {
        const cell = bucket[i];
        if (Math.floor(far[cell] / CELL) !== ring) continue; // it was reached sooner another way
        const c = cell % cols;
        for (const [dc, dr] of steps) {
          const next = cell + dc + dr * cols;
          if (c + dc < 0 || c + dc >= cols || next < 0 || next >= blocked.length || blocked[next]) continue;
          if (dc && dr && (blocked[cell + dc] || blocked[cell + dr * cols])) continue;
          const reach = far[cell] + (dc && dr ? CELL * Math.SQRT2 : CELL);
          if (reach >= far[next] - 1e-3) continue;
          far[next] = reach;
          buckets[Math.floor(reach / CELL) % 4].push(next);
        }
      }
      bucket.length = 0;
    }
    return far;
  }

  /** The points of a walk between two places, straightened, or null when there is no way. */
  route(from, to) {
    const goal = this.nearest(to.x, to.y);
    const start = this.nearest(from.x, from.y);
    if (goal < 0 || start < 0) return null;
    const far = this.distances(goal);
    if (far[start] === Infinity) return null;
    const { cols } = this;
    const cells = [start];
    for (let cell = start; cell !== goal;) {
      let best = cell;
      const c = cell % cols;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const next = cell + dc + dr * cols;
          if (c + dc < 0 || c + dc >= cols || next < 0 || next >= far.length) continue;
          if (dc && dr && (this.blocked[cell + dc] || this.blocked[cell + dr * cols])) continue;
          if (far[next] < far[best]) best = next;
        }
      }
      if (best === cell) return null;
      cell = best;
      cells.push(cell);
    }
    return this.straighten(cells.map((cell) => this.point(cell)));
  }

  /** Can a person walk straight from one point to the other? */
  clear(a, b) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 2));
    for (let i = 0; i <= steps; i++) {
      const cell = this.cell(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
      if (cell < 0 || this.blocked[cell]) return false;
    }
    return true;
  }

  straighten(points) {
    const kept = [points[0]];
    for (let i = 0; i < points.length - 1;) {
      let next = points.length - 1;
      while (next > i + 1 && !this.clear(points[i], points[next])) next = i + 1 + Math.floor((next - i - 1) * 0.8);
      kept.push(points[next]);
      i = next;
    }
    return kept;
  }
}

export const lengthOf = (points) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
