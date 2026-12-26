// The plan as an architect draws it: solid walls, door swings, glass, furniture and
// dimension lines. Drawn in inches. The same drawing goes on the page and into a file.

import { SYMBOLS } from '../content/symbols.js';
import { namesOf, sweep } from '../core/checks.js';
import { area, length } from '../core/units.js';
import { areaOf, clearRect, footprint, gap, thickness, wallOf, wallsOf } from '../core/walls.js';
import { svg } from './dom.js';

const shape = ([kind, ...n]) => {
  if (kind === 'R') return svg('rect', { x: n[0], y: n[1], width: n[2], height: n[3], rx: n[4] });
  if (kind === 'C') return svg('circle', { cx: n[0], cy: n[1], r: n[2] });
  if (kind === 'E') return svg('ellipse', { cx: n[0], cy: n[1], rx: n[2], ry: n[3] });
  return svg('polyline', { points: n.join(' ') });
};

/** Words with a dark edge behind them. Two copies, because not every browser paints the edge first. */
const lettering = (attributes, words) => ['halo', ''].map((kind) => svg('text', { ...attributes, class: `${attributes.class ?? ''} ${kind}`.trim() }, words));

const box = ({ x0, y0, x1, y1 }, attributes) => svg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, ...attributes });

/** One dimension line with a tick at each stop and a size between each pair. */
function chain(axis, stops, at, tail, text, metric) {
  const group = svg('g', { class: 'size-line' });
  const point = (p, q) => (axis === 'h' ? [p, q] : [q, p]);
  const line = (a, b) => svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
  group.append(line(point(stops[0], at), point(stops.at(-1), at)));
  const tick = text * 0.32;
  for (const stop of stops) {
    const [x, y] = point(stop, at);
    group.append(svg('line', { x1: x - tick, y1: y + tick, x2: x + tick, y2: y - tick, class: 'tick' }));
    group.append(line(point(stop, at + Math.sign(tail - at) * text * 0.5), point(stop, tail)));
  }
  for (let i = 0; i + 1 < stops.length; i++) {
    const wide = stops[i + 1] - stops[i];
    const label = length(wide, metric);
    if (label.length * text * 0.56 > wide - tick * 2) continue;
    const [x, y] = point((stops[i] + stops[i + 1]) / 2, at);
    group.append(...lettering({ x, y: y + text * 0.35, 'font-size': text, ...(axis === 'v' ? { transform: `rotate(-90 ${x} ${y})` } : {}) }, label));
  }
  return group;
}

/**
 * @param text size of the lettering in inches of house, so that it reads the same at any zoom
 * @param marks { selected, faults } what to point out
 * @param hours sun hours for each room, or null
 */
export function draw(plan, { text, metric = false, marks = {}, hours = null, sizes = true }) {
  const walls = wallsOf(plan.rooms);
  const names = namesOf(plan);
  const { selected, faults } = marks;
  const rooms = svg('g', { class: 'rooms' });
  const items = svg('g', { class: 'items' });
  const solid = svg('g', { class: 'solid' });
  const openings = svg('g', { class: 'openings' });
  const labels = svg('g', { class: 'labels' });
  const lines = svg('g', { class: 'lines' });

  for (const room of plan.rooms) {
    const on = selected?.type === 'room' && selected.id === room.id;
    rooms.append(svg('rect', { x: room.x, y: room.y, width: room.w, height: room.h, class: `floor ${on ? 'on' : ''} ${faults?.rooms.includes(room.id) ? 'bad' : ''}` }));
  }

  // Rugs go under everything else.
  for (const item of [...plan.items].sort((a, b) => (b.kind === 'rug') - (a.kind === 'rug'))) {
    const on = selected?.type === 'item' && selected.id === item.id;
    const group = svg('g', { transform: `translate(${item.x} ${item.y}) rotate(${item.turn * 90})`, class: `item ${item.kind} ${on ? 'on' : ''} ${faults?.items.includes(item.id) ? 'bad' : ''}` });
    group.append(...SYMBOLS[item.kind].map(shape));
    items.append(group);
  }

  for (const wall of walls) solid.append(box(footprint(wall)));
  if (selected?.type === 'wall') solid.append(box(footprint(selected.wall), { class: 'on' }));

  for (const one of plan.openings) {
    const wall = wallOf(walls, one);
    if (!wall) continue;
    const deep = thickness(wall) / 2;
    const hole = gap(one, deep + 0.2);
    const on = selected?.type === 'opening' && selected.id === one.id;
    const group = svg('g', { class: `opening ${one.kind} ${on ? 'on' : ''} ${faults?.openings.includes(one.id) ? 'bad' : ''}` });
    group.append(box(hole, { class: 'hole' }));
    const across = (from, to, shift) => (one.axis === 'v' ? { x1: one.c + shift, x2: one.c + shift, y1: from, y2: to } : { x1: from, x2: to, y1: one.c + shift, y2: one.c + shift });
    const [from, to] = [one.at - one.width / 2, one.at + one.width / 2];
    if (one.kind === 'window') group.append(box(gap(one, deep), { class: 'frame' }), svg('line', across(from, to, 0)));
    if (one.kind === 'slider') group.append(box(gap(one, deep), { class: 'frame' }), svg('line', across(from, one.at + 3, -1)), svg('line', across(one.at - 3, to, 1)));
    if (one.kind === 'open') group.append(svg('line', { ...across(from, to, -deep), class: 'dash' }), svg('line', { ...across(from, to, deep), class: 'dash' }));
    if (one.kind === 'door') {
      const swing = sweep(one, wall);
      const side = one.axis === 'v' ? Math.sign((swing.x0 + swing.x1) / 2 - one.c) : Math.sign((swing.y0 + swing.y1) / 2 - one.c);
      const [hinge, latch] = one.flip & 1 ? [to, from] : [from, to];
      const r = one.width;
      const at = (along, out) => (one.axis === 'v' ? [one.c + side * out, along] : [along, one.c + side * out]);
      const [hx, hy] = at(hinge, 0);
      const [ox, oy] = at(hinge, r);
      const [lx, ly] = at(latch, 0);
      // Which way round the arc goes depends on the hand of the door.
      const turn = (ox - hx) * (ly - hy) - (oy - hy) * (lx - hx) > 0 ? 1 : 0;
      group.append(svg('path', { d: `M${ox} ${oy}A${r} ${r} 0 0 ${turn} ${lx} ${ly}`, class: 'arc' }), svg('line', { x1: hx, y1: hy, x2: ox, y2: oy, class: 'leaf' }));
    }
    openings.append(group);
  }

  for (const room of plan.rooms) {
    const floor = clearRect(room, walls);
    const [wide, tall] = [floor.x1 - floor.x0, floor.y1 - floor.y0];
    const name = names[room.id];
    const small = `${length(wide, metric)} × ${length(tall, metric)}`;
    const upright = tall > wide * 1.4 && name.length * text * 0.58 > wide;
    const [along, up] = upright ? [tall, wide] : [wide, tall];
    if (up < text * 1.5) continue;
    const size = Math.min(text, (along * 0.92) / (name.length * 0.58));
    if (size < text * 0.62) continue;
    const [x, y] = [room.x + room.w / 2, room.y + room.h / 2];
    const rows = [[name, size, 'name']];
    if (up > text * 3.4 && small.length * text * 0.42 < along) rows.push([small, text * 0.8, 'small']);
    if (hours?.[room.id]?.hours >= 0.25 && up > text * (rows.length + 1) * 1.6) rows.push([`${hours[room.id].hours.toFixed(1)} h sun`, text * 0.8, 'sun']);
    const group = svg('g', { ...(upright ? { transform: `rotate(-90 ${x} ${y})` } : {}) });
    const total = rows.reduce((sum, [, s]) => sum + s * 1.32, 0);
    let top = y - total / 2;
    for (const [words, s, kind] of rows) {
      group.append(...lettering({ x, y: top + s, 'font-size': s, class: kind }, words));
      top += s * 1.32;
    }
    labels.append(group);
  }

  if (sizes) {
    const [x0, y0] = [Math.min(...plan.rooms.map(({ x }) => x)), Math.min(...plan.rooms.map(({ y }) => y))];
    const [x1, y1] = [Math.max(...plan.rooms.map(({ x, w }) => x + w)), Math.max(...plan.rooms.map(({ y, h }) => y + h))];
    const stops = (list) => [...new Set(list)].sort((a, b) => a - b);
    const top = stops(plan.rooms.filter(({ y }) => y === y0).flatMap(({ x, w }) => [x, x + w]).concat(x0, x1));
    const left = stops(plan.rooms.filter(({ x }) => x === x0).flatMap(({ y, h }) => [y, y + h]).concat(y0, y1));
    const s = text * 0.82;
    lines.append(chain('h', top, y0 - text * 1.9, y0 - text * 0.7, s, metric), chain('v', left, x0 - text * 1.9, x0 - text * 0.7, s, metric));
    if (top.length > 2) lines.append(chain('h', [x0, x1], y1 + text * 1.9, y1 + text * 0.7, s, metric));
    if (left.length > 2) lines.append(chain('v', [y0, y1], x1 + text * 1.9, x1 + text * 0.7, s, metric));
  }
  return [rooms, items, solid, openings, labels, lines];
}

export const totalArea = (plan) => {
  const walls = wallsOf(plan.rooms);
  return plan.rooms.reduce((sum, room) => sum + areaOf(clearRect(room, walls)), 0);
};

const INK = `
svg{background:#fff;font-family:Manrope,system-ui,sans-serif}
.floor{fill:#fff}.solid rect{fill:#111}.hole{fill:#fff}
.item *{fill:#fff;stroke:#777;stroke-width:1}
.opening line,.opening path,.frame{fill:none;stroke:#111;stroke-width:1}.dash{stroke-dasharray:5 4;stroke:#999}.arc{stroke:#888}
text{text-anchor:middle;fill:#111}.halo{stroke:#fff;stroke-width:4px;stroke-linejoin:round}.name{font-weight:700}.title{text-anchor:start}
.size-line line{stroke:#555;stroke-width:.8}.size-line text{fill:#333}`;

/** The plan on white paper, as SVG text. */
export function sheet(plan, { title, metric }) {
  const xs = plan.rooms.flatMap(({ x, w }) => [x, x + w]);
  const ys = plan.rooms.flatMap(({ y, h }) => [y, y + h]);
  const pad = 70;
  const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  const [w, h] = [Math.max(...xs) - x + pad, Math.max(...ys) - y + pad + 34];
  const page = svg('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: `${x} ${y} ${w} ${h}`, width: w * 3, height: h * 3 });
  page.append(svg('style', {}, INK), svg('rect', { x, y, width: w, height: h, fill: '#fff' }), ...draw(plan, { text: 11, metric }));
  const foot = y + h - 16;
  page.append(svg('text', { x: x + 24, y: foot, 'font-size': 11, class: 'name title' }, `${title}, ${area(totalArea(plan), metric)}`));
  // North arrow and a ten foot scale.
  const [ax, ay] = [x + w - 34, foot - 8];
  page.append(svg('g', { transform: `translate(${ax} ${ay}) rotate(${plan.north})` }, svg('path', { d: 'M0 -15L6 8L0 4L-6 8Z', fill: '#111' }), svg('text', { x: 0, y: -18, 'font-size': 8 }, 'N')));
  const long = metric ? 118.11 : 120;
  page.append(svg('path', { d: `M${ax - 40 - long} ${foot - 6}v6h${long}v-6`, fill: 'none', stroke: '#111' }), svg('text', { x: ax - 40 - long / 2, y: foot - 5, 'font-size': 8 }, metric ? '3 m' : '10 ft'));
  return new XMLSerializer().serializeToString(page);
}

