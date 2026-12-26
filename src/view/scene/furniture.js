// Furniture, built from boxes and cylinders. Each piece stands on the origin with its
// back to -z and its width along x, in inches, and becomes one mesh in feet.

import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Group, Mesh, SphereGeometry } from '../../../vendor/three/three.module.min.js';
import { RoundedBoxGeometry } from '../../../vendor/three/RoundedBoxGeometry.js';
import { CATALOG } from '../../content/catalog.js';
import { tint } from './faces.js';
import { roomMaterial } from './light.js';

const WOOD = '#a9794c';
const DARK = '#5a3f2a';
const LINEN = '#e9e4da';
const CLOTH = '#8b9298';
const CREAM = '#d8cfbf';
const WHITE = '#f1f1ef';
const STEEL = '#a7abaf';
const BLACK = '#1c1d1f';
const STONE = '#d9d5cd';
const LEAF = '#4f6f47';
const CABINET = '#3f4a4b';

/** Collects parts and merges them. y is the bottom of a part, not its middle. */
class Kit {
  constructor() {
    this.place = [];
    this.normal = [];
    this.color = [];
  }

  take(geometry, x, y, z, color) {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    const { array } = plain.attributes.position;
    const shade = tint(color);
    for (let i = 0; i < array.length; i += 3) {
      this.place.push((array[i] + x) / 12, (array[i + 1] + y) / 12, (array[i + 2] + z) / 12);
      this.color.push(shade.r, shade.g, shade.b);
    }
    this.normal.push(...plain.attributes.normal.array);
    return this;
  }

  /** A box w wide, h high and d deep, with soft edges when r is given. */
  box(w, h, d, x, y, z, color, r = 0) {
    return this.take(r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)) : new BoxGeometry(w, h, d), x, y + h / 2, z, color);
  }

  can(r, h, x, y, z, color, top = r, sides = 24) {
    return this.take(new CylinderGeometry(top, r, h, sides), x, y + h / 2, z, color);
  }

  ball(r, x, y, z, color, squash = 1) {
    const geometry = new SphereGeometry(r, 18, 12);
    geometry.scale(1, squash, 1);
    return this.take(geometry, x, y, z, color);
  }

  legs(w, d, h, color, thick = 1.6, inset = 2) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) this.box(thick, h, thick, x * (w / 2 - inset), 0, z * (d / 2 - inset), color);
    return this;
  }

  geometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.place), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    return geometry;
  }
}

function chair(kit, x, z, facing, color = WOOD) {
  // facing 1 looks toward +z, -1 toward -z.
  kit.box(17, 2, 17, x, 17, z, color, 1);
  kit.box(17, 14, 1.6, x, 19, z - facing * 7.6, color, 0.7);
  for (const dx of [-7, 7]) for (const dz of [-7, 7]) kit.box(1.3, 17, 1.3, x + dx, 0, z + dz, color);
}

function sideChair(kit, x, z, facing, color = WOOD) {
  kit.box(17, 2, 17, x, 17, z, color, 1);
  kit.box(1.6, 14, 17, x - facing * 7.6, 19, z, color, 0.7);
  for (const dx of [-7, 7]) for (const dz of [-7, 7]) kit.box(1.3, 17, 1.3, x + dx, 0, z + dz, color);
}

function bed(kit, w, d, pillows, blanket) {
  kit.box(w, 40, 3, 0, 0, -d / 2 + 1.5, DARK, 1);
  kit.box(w - 1, 8, d - 3, 0, 4, 1.5, DARK, 1);
  kit.box(w - 2, 11, d - 5, 0, 11, 1.5, LINEN, 3);
  kit.box(w - 0.6, 5, d * 0.62, 0, 18.4, d * 0.175, blanket, 2.4);
  kit.box(w - 0.4, 2.4, 9, 0, 21.6, -d * 0.1, LINEN, 1.2);
  const wide = (w - 8) / pillows;
  for (let n = 0; n < pillows; n++) kit.box(wide - 3, 6, 15, (n - (pillows - 1) / 2) * wide, 21, -d / 2 + 13, WHITE, 3);
}

function cabinet(kit, w, d, doors, top = STONE) {
  kit.box(w, 3.5, d - 3, 0, 0, -1.5, BLACK);
  kit.box(w, 31, d - 1, 0, 3.5, -0.5, CABINET);
  const wide = w / doors;
  for (let n = 0; n < doors; n++) {
    const x = (n - (doors - 1) / 2) * wide;
    kit.box(wide - 0.7, 23, 0.8, x, 4, d / 2 - 0.9, '#4a5657', 0.3);
    kit.box(wide - 0.7, 6.4, 0.8, x, 27.8, d / 2 - 0.9, '#4a5657', 0.3);
    kit.box(Math.min(6, wide - 6), 0.6, 0.9, x, 30.6, d / 2, STEEL);
  }
  if (top) kit.box(w, 1.6, d, 0, 34.5, 0, top);
}

const BUILD = {
  bed: (k) => bed(k, 62, 84, 2, '#7d8a86'),
  twin: (k) => bed(k, 40, 80, 1, '#a4705a'),
  nightstand: (k) => k.box(20, 16, 17, 0, 6, 0, WOOD, 0.8).legs(20, 17, 6, DARK).box(18, 0.5, 0.6, 0, 13, 8.5, DARK).can(2.4, 1, 0, 22, 0, BLACK).can(0.4, 8, 0, 23, 0, BLACK).can(5, 7, 0, 29, 0, '#f3e6cc', 3.6),
  wardrobe: (k) => {
    k.box(60, 84, 23, 0, 0, -0.5, CREAM);
    for (const x of [-20, 0, 20]) k.box(19.5, 81, 0.8, x, 2, 11.3, '#e3dbcc', 0.3).box(0.7, 12, 0.9, x + (x > 0 ? -7.6 : 7.6), 36, 12, DARK);
  },
  dresser: (k) => {
    k.box(56, 27, 19, 0, 5, 0, WOOD, 0.8).legs(56, 20, 5, DARK);
    for (const x of [-14, 14]) for (const y of [6.4, 15, 23.6]) k.box(26.6, 7.6, 0.8, x, y, 9.4, '#b88758', 0.3).box(7, 0.6, 0.9, x, y + 4.4, 10, DARK);
  },
  sofa: (k) => {
    k.box(84, 10, 35, 0, 5, 0, CLOTH, 2.4).box(84, 24, 9, 0, 7, -14, CLOTH, 3.4);
    for (const x of [-39, 39]) k.box(8, 18, 36, x, 6, 0, CLOTH, 3);
    for (const x of [-17.6, 17.6]) k.box(34.6, 7, 25, x, 14, 4.6, '#969da3', 2.8).box(33, 15, 7, x, 19, -7, '#969da3', 3);
    k.box(14, 13, 5, -28, 21, -1.4, '#b06a48', 2.4).legs(78, 33, 5, DARK);
  },
  armchair: (k) => {
    k.box(31, 9, 31, 0, 6, 0, '#b06a48', 2.4).box(31, 23, 8, 0, 8, -12.6, '#b06a48', 3.4);
    for (const x of [-14, 14]) k.box(5, 16, 31, x, 7, 0, '#b06a48', 2.2);
    k.box(22, 6, 22, 0, 13.6, 3, '#bd7a57', 2.6).legs(30, 31, 6, DARK);
  },
  coffee: (k) => k.box(46, 1.8, 25, 0, 13.2, 0, WOOD, 0.8).box(40, 1, 20, 0, 5, 0, WOOD).legs(46, 25, 13.2, DARK, 1.8).box(10, 1.4, 7, -9, 15, 1, '#39545f').box(8.6, 1.1, 6, -9.4, 16.4, 0.6, '#d6d0c4').can(2.6, 5, 11, 15, -2, WHITE, 3.2),
  media: (k) => {
    k.box(66, 13, 15, 0, 5, 0, WOOD, 0.8).legs(66, 16, 5, DARK);
    for (const x of [-21.6, 0, 21.6]) k.box(21, 11, 0.8, x, 6, 7.4, '#b88758', 0.3);
    k.box(20, 0.8, 8, 0, 18, -1, BLACK).box(5, 3, 2, 0, 18.6, -1.6, BLACK).box(58, 32, 1.6, 0, 21.4, -1.6, BLACK, 0.6);
  },
  bookshelf: (k) => {
    k.box(1.2, 78, 12, -17.4, 0, 0, WOOD).box(1.2, 78, 12, 17.4, 0, 0, WOOD).box(34, 77, 0.6, 0, 0.6, -5.6, '#93683f');
    const spines = ['#7a3b32', '#39545f', '#c9b48b', '#4f6f47', '#d8d2c6', '#2f3337', '#a4705a', '#5d6b86'];
    let n = 3;
    for (const y of [2, 17, 32, 47, 62, 76.8]) {
      k.box(34, 1.2, 11.6, 0, y, 0, WOOD);
      if (y > 70) break;
      for (let x = -15.4; x < 9 + (n % 3) * 2;) {
        const thick = 1.1 + ((n * 7) % 5) * 0.32;
        k.box(thick, 8.6 + ((n * 5) % 7) * 0.45, 7.4, x + thick / 2, y + 1.2, 0.4, spines[n % spines.length]);
        x += thick + 0.12;
        n++;
      }
    }
  },
  rug: (k) => k.box(108, 0.4, 78, 0, 0, 0, '#c9bda9').box(100, 0.1, 70, 0, 0.4, 0, '#8d8375').box(97, 0.1, 67, 0, 0.45, 0, '#d5cbb9'),
  lamp: (k) => k.can(6, 1, 0, 0, 0, BLACK).can(0.5, 50, 0, 1, 0, BLACK).can(7.5, 11, 0, 50, 0, '#f3e6cc', 5.4),
  plant: (k) => {
    k.can(6, 13, 0, 0, 0, '#c9c4b8', 7.6).can(6.8, 0.6, 0, 12.4, 0, '#3b2c20').can(0.9, 24, 0, 13, 0, DARK, 0.6);
    for (const [x, y, z, r] of [[0, 47, 0, 9.4], [5, 40, 3, 7.6], [-5, 41, -3, 7.6], [2, 36, -5.4, 6.6], [-3.4, 34.6, 4.6, 6.6], [0, 53, 1, 6]]) k.ball(r, x, y, z, LEAF, 0.86);
  },
  dining: (k) => {
    k.box(74, 1.8, 38, 0, 28.2, 0, WOOD, 0.8).legs(68, 32, 28.2, DARK, 2.4);
    for (const x of [-20, 20]) {
      chair(k, x, -26.5, 1);
      chair(k, x, 26.5, -1);
    }
    k.can(5, 3, 0, 30, 0, WHITE, 7);
  },
  bistro: (k) => {
    k.box(30, 1.6, 28, 0, 28.4, 0, WOOD, 0.8).can(1.4, 28, 0, 0.6, 0, BLACK).can(9, 0.8, 0, 0, 0, BLACK).can(2, 6, 0, 30, 0, WHITE, 2.6);
    sideChair(k, -24, 0, 1);
    sideChair(k, 24, 0, -1);
  },
  desk: (k) => {
    k.box(54, 1.6, 26, 0, 28.4, -10, WOOD, 0.7).legs(54, 26, 0.1, DARK);
    for (const x of [-25, 25]) for (const z of [-21, 1]) k.box(1.6, 28.4, 1.6, x, 0, z, DARK);
    k.box(23, 14, 1, 0, 34, -17, BLACK, 0.5).box(3, 5, 2, 0, 30, -18, BLACK).box(9, 0.6, 6, 0, 30, -17.6, BLACK).box(16, 0.7, 5.6, 0, 30, -6, '#d9d9d9', 0.3);
    chair(k, 0, 13, -1, '#8b9298');
  },
  counter: (k) => cabinet(k, 36, 25, 2),
  corner: (k) => {
    k.box(25, 3.5, 25, 0, 0, 0, BLACK).box(25, 31, 25, 0, 3.5, 0, CABINET).box(25, 1.6, 25, 0, 34.5, 0, STONE);
  },
  sink: (k) => {
    cabinet(k, 36, 25, 2, null);
    // The top is four pieces around the basin.
    k.box(36, 1.6, 4, 0, 34.5, -10.5, STONE).box(36, 1.6, 4, 0, 34.5, 10.5, STONE).box(5, 1.6, 17, -15.5, 34.5, 0, STONE).box(5, 1.6, 17, 15.5, 34.5, 0, STONE);
    k.box(26, 0.5, 17, 0, 34.6, 0, STEEL).can(0.6, 9, 0, 36, -10, STEEL).box(0.9, 0.9, 7, 0, 44.4, -7, STEEL);
  },
  stove: (k) => {
    k.box(29.6, 34, 25, 0, 1, -0.5, STEEL).box(29.6, 1.2, 25, 0, 35, -0.5, BLACK).box(24, 14, 0.8, 0, 8, 12.4, BLACK, 0.4).box(24, 0.9, 1.4, 0, 25, 13, '#d5d8da');
    for (const x of [-7.4, 7.4]) for (const z of [-6.6, 5.6]) k.can(4, 0.4, x, 36.2, z, '#333538').can(2, 0.5, x, 36.3, z, '#4a4c50');
    for (const x of [-9, -3, 3, 9]) k.can(1, 1, x, 29.4, 12.8, BLACK);
  },
  fridge: (k) => k.box(36, 69, 26, 0, 1, -1.5, STEEL, 0.6).box(17.6, 42, 1.4, -9, 27, 12.6, '#b7bbbf', 0.5).box(17.6, 42, 1.4, 9, 27, 12.6, '#b7bbbf', 0.5).box(35.6, 23, 1.4, 0, 2.6, 12.6, '#b7bbbf', 0.5).box(0.9, 26, 1.4, -2, 34, 13.8, '#dfe2e4').box(0.9, 26, 1.4, 2, 34, 13.8, '#dfe2e4').box(24, 0.9, 1.4, 0, 22.4, 13.8, '#dfe2e4'),
  island: (k) => {
    k.box(68, 3.5, 22, 0, 0, -9, BLACK).box(68, 31, 24, 0, 3.5, -9, CABINET).box(72, 1.8, 36, 0, 34.5, -6, STONE, 0.6);
    for (const x of [-22, 0, 22]) {
      k.can(6.6, 2, x, 23, 16, WOOD, 6.6);
      for (const dx of [-4, 4]) for (const dz of [-4, 4]) k.box(1, 23, 1, x + dx, 0, 16 + dz, BLACK);
    }
  },
  toilet: (k) => k.box(17, 15, 7, 0, 14, -10.4, WHITE, 1.6).box(9, 14, 17, 0, 0, 0, WHITE, 3).can(6.4, 3.4, 0, 12.6, 5.4, WHITE, 7.6).box(14.6, 3.4, 10, 0, 12.6, -1, WHITE, 1.4).can(7.5, 1.2, 0, 16, 5.4, '#fafafa').box(15, 1.2, 9, 0, 16, -0.6, '#fafafa', 0.5),
  vanity: (k) => {
    cabinet(k, 36, 21, 2);
    k.can(7, 0.4, 0, 36, 1.4, WHITE).can(5.4, 0.5, 0, 36.1, 1.4, '#d5d8da').can(0.6, 6, 0, 36, -7, STEEL).box(0.9, 0.9, 5, 0, 41.4, -5, STEEL).box(28, 32, 0.8, 0, 44, -10, '#c5d2d8', 0.3);
  },
  tub: (k) => {
    k.box(60, 3, 32, 0, 0, 0, WHITE).box(60, 21, 3.4, 0, 0, -14.3, WHITE, 1.2).box(60, 21, 3.4, 0, 0, 14.3, WHITE, 1.2).box(4.4, 21, 32, -27.8, 0, 0, WHITE, 1.2).box(4.4, 21, 32, 27.8, 0, 0, WHITE, 1.2);
    k.box(51, 9, 25.6, 0, 3, 0, '#cfe0e6').can(0.7, 6, -26, 21, -5, STEEL).box(5, 0.9, 0.9, -23.8, 26, -5, STEEL);
  },
  shower: (k) => k.box(42, 3, 36, 0, 0, 0, WHITE).box(38, 0.3, 32, 0, 3, 0, '#c9ced0').box(1, 74, 1, -20.5, 3, 17.5, STEEL).box(1, 74, 1, 20.5, 3, 17.5, STEEL).box(42, 1, 1, 0, 77, 17.5, STEEL).can(0.5, 40, 0, 38, -16.6, STEEL).box(0.9, 0.9, 9, 0, 78, -12.6, STEEL).can(4, 0.8, 0, 77, -8, STEEL),
  laundry: (k) => {
    for (const x of [-13.9, 13.9]) k.box(27, 38, 29, x, 0, -0.5, WHITE, 0.8).can(0.1, 0.1, x, 36, 14, WHITE).box(24, 4, 0.6, x, 32, 14, '#d5d8da', 0.2);
    for (const x of [-13.9, 13.9]) {
      const ring = new CylinderGeometry(8.6, 8.6, 1, 28);
      ring.rotateX(Math.PI / 2);
      const pane = new CylinderGeometry(6.4, 6.4, 1.2, 28);
      pane.rotateX(Math.PI / 2);
      k.take(ring, x, 18, 14.2, STEEL).take(pane, x, 18, 14.4, BLACK);
    }
  },
};

const made = new Map();
function geometryOf(kind) {
  if (!made.has(kind)) {
    const kit = new Kit();
    BUILD[kind](kit);
    made.set(kind, kit.geometry());
  }
  return made.get(kind);
}

/** All the furniture in a plan, kept in step with it. */
export class Furniture {
  constructor() {
    this.group = new Group();
    this.meshes = new Map();
  }

  sync(plan, light, roomOf) {
    const seen = new Set();
    for (const item of plan.items) {
      seen.add(item.id);
      let mesh = this.meshes.get(item.id);
      if (mesh && mesh.userData.kind !== item.kind) {
        this.drop(item.id);
        mesh = null;
      }
      if (!mesh) {
        mesh = new Mesh(geometryOf(item.kind), roomMaterial({ roughness: item.kind === 'rug' ? 1 : 0.72 }, true));
        mesh.castShadow = mesh.receiveShadow = !CATALOG[item.kind].walk;
        mesh.receiveShadow = true;
        mesh.userData.kind = item.kind;
        this.meshes.set(item.id, mesh);
        this.group.add(mesh);
      }
      mesh.position.set(item.x / 12, 0.02, item.y / 12);
      mesh.rotation.y = (-item.turn * Math.PI) / 2;
      const room = light[roomOf(item)?.id];
      if (!room) continue;
      mesh.material.userData.own.uRoom.value.fromArray(room.rect);
      mesh.material.userData.own.uSky.value = room.sky;
    }
    for (const id of this.meshes.keys()) if (!seen.has(id)) this.drop(id);
  }

  /** Point out some of the pieces, by a glow. */
  mark(ids, color) {
    for (const [id, mesh] of this.meshes) {
      mesh.material.emissive.set(ids.has(id) ? color : '#000000');
      mesh.material.emissiveIntensity = 0.42;
    }
  }

  drop(id) {
    const mesh = this.meshes.get(id);
    this.group.remove(mesh);
    mesh.material.dispose();
    this.meshes.delete(id);
  }
}
