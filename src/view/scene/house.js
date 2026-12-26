// The house as meshes: walls, floors, ceilings, doors, windows and the roof.

import { BackSide, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial } from '../../../vendor/three/three.module.min.js';
import { ROOMS } from '../../content/rooms.js';
import { sweep } from '../../core/checks.js';
import { roofOf } from '../../core/roof.js';
import { eachFace, holes, wallBoxes } from '../../core/solid.js';
import { HEAD, WALL } from '../../core/units.js';
import { areaOf, clearRect, isOutside, roomAt, thickness, wallOf, wallsOf } from '../../core/walls.js';
import { Faces, tint } from './faces.js';
import { makeFloors } from './floors.js';
import { alsoCut, roomMaterial } from './light.js';

const PAINT = { bath: '#d9e2e4', bedroom: '#e6e2da', studio: '#e9e5dd', office: '#dfe3dc', kitchen: '#ebe8e2', laundry: '#dfe4e6' };
const WHITE = '#ebe7df';
const STUCCO = '#e8e4dc';
const FRAME = '#26272a';
const DOOR = '#d8d2c7';
const FRONT = '#8a4b2c';

/** What the light needs to know about each room: its floor, its open sides, and how much sky it sees. */
export function roomLight(plan, walls) {
  const glass = {};
  const open = Object.fromEntries(plan.rooms.map(({ id }) => [id, [0, 0, 0, 0]]));
  const joined = [];
  for (const one of plan.openings) {
    const wall = wallOf(walls, one);
    if (!wall) continue;
    if (one.kind === 'open') {
      joined.push([wall.a, wall.b, one.width * HEAD]);
      const share = Math.min(1, (one.width / (wall.to - wall.from)) * 1.15);
      open[wall.a][wall.axis === 'v' ? 2 : 3] = Math.max(open[wall.a][wall.axis === 'v' ? 2 : 3], share);
      open[wall.b][wall.axis === 'v' ? 0 : 1] = Math.max(open[wall.b][wall.axis === 'v' ? 0 : 1], share);
    } else if (isOutside(wall) && one.kind !== 'door') {
      glass[wall.a ?? wall.b] = (glass[wall.a ?? wall.b] ?? 0) + one.width * (HEAD - one.sill);
    } else if (one.kind === 'door' && wall.a && wall.b) joined.push([wall.a, wall.b, one.width * HEAD * 0.35]);
  }
  const floor = Object.fromEntries(plan.rooms.map((room) => [room.id, clearRect(room, walls)]));
  const own = (id) => (glass[id] ?? 0) / areaOf(floor[id]);
  const sky = Object.fromEntries(plan.rooms.map(({ id }) => [id, own(id)]));
  // Light borrowed through openings from the room next door.
  for (const [a, b, size] of joined) {
    sky[a] += Math.min(0.5, size / areaOf(floor[a])) * own(b) * 0.8;
    sky[b] += Math.min(0.5, size / areaOf(floor[b])) * own(a) * 0.8;
  }
  return Object.fromEntries(plan.rooms.map(({ id }) => {
    const { x0, y0, x1, y1 } = floor[id];
    return [id, { rect: [x0 / 12, y0 / 12, x1 / 12, y1 / 12], open: open[id], sky: 0.16 + 0.84 * Math.min(1, sky[id] / 0.16) ** 0.7 }];
  }));
}

export class House {
  constructor() {
    this.group = new Group();
    this.floors = makeFloors();
    this.wallMaterial = roomMaterial({ roughness: 0.92 });
    this.trimMaterial = roomMaterial({ roughness: 0.5 });
    this.floorMaterials = Object.fromEntries(Object.entries(this.floors).map(([name, { map, roughness }]) => [name, roomMaterial({ map, roughness })]));
    this.glassMaterial = alsoCut(new MeshPhysicalMaterial({ color: '#bcd6e4', transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0, side: DoubleSide, depthWrite: false }));
    this.roofMaterial = new MeshStandardMaterial({ color: '#3a3c40', roughness: 0.72, metalness: 0.15, side: DoubleSide });
    // Casts the shadow of the whole house, however much of it is cut away.
    this.ghost = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: BackSide });
    this.parts = {};
    for (const name of ['walls', 'trim', 'glass', 'ceilings', 'roof', 'shadow', 'lid', 'doors', ...Object.keys(this.floors)]) {
      const mesh = new Mesh(new BufferGeometry(), this.materialOf(name));
      mesh.frustumCulled = false;
      this.parts[name] = mesh;
      this.group.add(mesh);
    }
    const { walls, trim, doors, glass, ceilings, roof, shadow, lid } = this.parts;
    for (const mesh of [walls, trim, doors, ceilings, roof, ...Object.keys(this.floors).map((name) => this.parts[name])]) mesh.receiveShadow = true;
    for (const mesh of [shadow, lid]) mesh.castShadow = true;
    glass.renderOrder = 3;
    ceilings.visible = roof.visible = false;
  }

  materialOf(name) {
    if (name === 'glass') return this.glassMaterial;
    if (name === 'roof') return this.roofMaterial;
    if (name === 'shadow' || name === 'lid') return this.ghost;
    if (name === 'walls' || name === 'ceilings') return this.wallMaterial;
    return this.floorMaterials[name] ?? this.trimMaterial;
  }

  put(name, geometry) {
    this.parts[name].geometry.dispose();
    this.parts[name].geometry = geometry;
  }

  build(plan) {
    const walls = wallsOf(plan.rooms);
    const light = roomLight(plan, walls);
    this.light = light;
    const boxes = wallBoxes(plan);
    const paint = (room) => tint(room ? PAINT[room.type] ?? WHITE : STUCCO);

    const solid = new Faces();
    eachFace(
      boxes,
      (corners, normal, [x, y], floor) => {
        const room = roomAt(plan.rooms, x, y);
        solid.add(corners, normal, paint(room), room ? light[room.id] : undefined, floor);
      },
      (corners, floor) => solid.add(corners, [0, 0, 1], tint(WHITE), undefined, floor, true),
    );
    this.put('walls', solid.geometry());

    const whole = new Faces();
    for (const box of boxes) whole.box(box, tint(WHITE));
    this.put('shadow', whole.geometry());

    const floors = Object.fromEntries(Object.keys(this.floors).map((name) => [name, new Faces()]));
    const ceilings = new Faces();
    const lid = new Faces();
    for (const room of plan.rooms) {
      const { x, y, w, h, id, type } = room;
      const faces = floors[ROOMS[type].floor];
      const [across, along] = this.floors[ROOMS[type].floor].size;
      const before = faces.uv.length;
      faces.add([[x, y + h, 0], [x + w, y + h, 0], [x + w, y, 0], [x, y, 0]], [0, 0, 1], tint('#ffffff'), light[id], -12);
      // Boards run the long way of the room.
      for (let i = before; i < faces.uv.length; i += 2) {
        const [u, v] = [faces.uv[i], faces.uv[i + 1]];
        [faces.uv[i], faces.uv[i + 1]] = w > h ? [v / across, u / along] : [u / across, v / along];
      }
      ceilings.add([[x, y, WALL], [x + w, y, WALL], [x + w, y + h, WALL], [x, y + h, WALL]], [0, 0, -1], tint('#f1eee8'), light[id], 0);
      lid.box({ x0: x - 12, x1: x + w + 12, y0: y - 12, y1: y + h + 12, z0: WALL, z1: WALL + 4 }, tint(WHITE));
    }
    for (const [name, faces] of Object.entries(floors)) this.put(name, faces.geometry());
    this.put('ceilings', ceilings.geometry());
    this.put('lid', lid.geometry());
    this.fit(plan, walls, light);
    this.put('roof', plan.roof === 'flat' ? flatRoof(plan.rooms) : hipRoof(plan.rooms));
  }

  /** Everything that sits in an opening. */
  fit(plan, walls, light) {
    const trim = new Faces();
    const doors = new Faces();
    const glass = new Faces();
    for (const { opening, wall, box } of holes(plan)) {
      const { axis, kind, sill } = opening;
      const [low, high] = axis === 'v' ? ['y0', 'y1'] : ['x0', 'x1'];
      const [front, back] = axis === 'v' ? ['x0', 'x1'] : ['y0', 'y1'];
      const deep = thickness(wall) / 2;
      const room = light[wall.a ?? wall.b];
      const slim = (from, to, z0, z1, depth, color, into, shift = 0) => into.box({ [low]: from, [high]: to, [front]: opening.c + shift - depth, [back]: opening.c + shift + depth, z0, z1 }, tint(color), room);
      const [from, to] = [box[low], box[high]];
      if (kind === 'open') continue;
      const color = isOutside(wall) ? FRAME : '#e4dfd5';
      const jut = isOutside(wall) && kind !== 'door' ? 1.2 : deep + 0.5;
      const bar = kind === 'door' ? 2.2 : 1.8;
      slim(from, from + bar, sill, HEAD, jut, color, trim);
      slim(to - bar, to, sill, HEAD, jut, color, trim);
      slim(from + bar, to - bar, HEAD - bar, HEAD, jut, color, trim);
      if (kind === 'window') slim(from + bar, to - bar, sill, sill + bar, deep + 0.7, color, trim);
      if (kind !== 'door') {
        const bays = Math.max(1, Math.round((to - from) / (kind === 'slider' ? 40 : 34)));
        for (let n = 1; n < bays; n++) {
          const at = from + ((to - from) * n) / bays;
          slim(at - 0.9, at + 0.9, sill + (kind === 'window' ? bar : 0), HEAD - bar, 1.2, FRAME, trim);
        }
        slim(from + bar, to - bar, sill + (kind === 'window' ? bar : 0.4), HEAD - bar, 0.3, '#ffffff', glass);
        continue;
      }
      // A hinged door stands open, square to its wall.
      const swing = sweep(opening, wall);
      const side = axis === 'v' ? Math.sign((swing.x0 + swing.x1) / 2 - opening.c) : Math.sign((swing.y0 + swing.y1) / 2 - opening.c);
      const hinge = opening.flip & 1 ? to - bar - 1.6 : from + bar;
      const near = opening.c + side * deep;
      const reach = near + side * (to - from - 2 * bar);
      const into = light[side > 0 ? wall.b ?? wall.a : wall.a ?? wall.b];
      const leaf = { [low]: hinge, [high]: hinge + 1.6, [front]: Math.min(near, reach), [back]: Math.max(near, reach), z0: 0.5, z1: HEAD - bar };
      doors.box(leaf, tint(isOutside(wall) ? FRONT : DOOR), into);
      const knob = reach - side * 3;
      doors.box({ [low]: hinge - 1.8, [high]: hinge + 3.4, [front]: knob - 1, [back]: knob + 1, z0: 35, z1: 37 }, tint('#b9a27a'), into);
    }
    this.put('trim', trim.geometry());
    this.put('doors', doors.geometry());
    this.put('glass', glass.geometry());
  }
}

function triangles(list) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(list.flat().map((n) => n / 12)), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const EDGE = 7; // thickness of the eaves

function hipRoof(rooms) {
  const list = [];
  for (const { x, y, size, heights, flip } of roofOf(rooms)) {
    const base = WALL + EDGE;
    const p = [[x, base + heights[0], y], [x + size, base + heights[1], y], [x + size, base + heights[2], y + size], [x, base + heights[3], y + size]];
    if (flip) list.push(p[0], p[3], p[1], p[1], p[3], p[2]);
    else list.push(p[0], p[2], p[1], p[0], p[3], p[2]);
    // Under the eaves, and a fascia wherever the roof ends.
    const under = p.map(([px, , pz]) => [px, WALL, pz]);
    list.push(under[0], under[1], under[2], under[0], under[2], under[3]);
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      if (heights[i] || heights[k]) continue;
      list.push(p[i], p[k], under[k], p[i], under[k], under[i]);
    }
  }
  return triangles(list);
}

function flatRoof(rooms) {
  const boxes = rooms.map(({ x, y, w, h }) => ({ x0: x - 15, x1: x + w + 15, y0: y - 15, y1: y + h + 15, z0: WALL, z1: WALL + 11 }));
  const list = [];
  eachFace(boxes, ([a, b, c, d]) => {
    const p = [a, b, c, d].map(([x, y, z]) => [x, z, y]);
    list.push(p[0], p[1], p[2], p[0], p[2], p[3]);
  });
  // The underside.
  for (const { x0, x1, y0, y1 } of boxes) list.push([x0, WALL, y0], [x1, WALL, y0], [x1, WALL, y1], [x0, WALL, y0], [x1, WALL, y1], [x0, WALL, y1]);
  return triangles(list);
}

