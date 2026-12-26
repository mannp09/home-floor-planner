// A pile of flat faces that becomes one mesh. Built in inches on the page (x, y, up z)
// and stored in feet in the room (x, up y, z).

import { BufferAttribute, BufferGeometry, Color } from '../../../vendor/three/three.module.min.js';

const NOWHERE = [0, 0, 0, 0];
const SHUT = [0, 0, 0, 0];
const OUTSIDE = { rect: NOWHERE, open: SHUT, sky: 1 };

export class Faces {
  constructor() {
    this.place = [];
    this.normal = [];
    this.color = [];
    this.uv = [];
    this.room = [];
    this.open = [];
    this.info = [];
  }

  /** corners go round the face counterclockwise as seen from its front. */
  add(corners, [nx, ny, nz], color, { rect, open, sky } = OUTSIDE, floor = 0, hidden = false, scale = 1) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = corners[i];
      this.place.push(x / 12, z / 12, y / 12);
      this.normal.push(nx, nz, ny);
      this.color.push(color.r, color.g, color.b);
      this.uv.push((nx ? y : x) / scale, (nz ? -y : z) / scale);
      this.room.push(...rect);
      this.open.push(...open);
      this.info.push(sky, floor / 12, hidden ? 1 : 0);
    }
  }

  /** A plain box. `room` is what its faces look into. */
  box({ x0, x1, y0, y1, z0, z1 }, color, room) {
    const face = (corners, normal) => this.add(corners, normal, color, room, z0);
    face([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0]);
    face([[x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1]], [1, 0, 0]);
    face([[x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1]], [0, -1, 0]);
    face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
    face([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], [0, 0, 1]);
    if (z0 > 0) face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
  }

  geometry() {
    const geometry = new BufferGeometry();
    const set = (name, list, size) => geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
    set('position', this.place, 3);
    set('normal', this.normal, 3);
    set('color', this.color, 3);
    set('uv', this.uv, 2);
    set('aRoom', this.room, 4);
    set('aOpen', this.open, 4);
    set('aInfo', this.info, 3);
    return geometry;
  }
}

const shades = new Map();
export function tint(hex) {
  if (!shades.has(hex)) shades.set(hex, new Color(hex));
  return shades.get(hex);
}
