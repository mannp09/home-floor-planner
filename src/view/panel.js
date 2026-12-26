// The card on the right. With nothing selected it shows the checks, the furniture or the
// challenges. With something selected it shows what can be done to that.

import { CATALOG } from '../content/catalog.js';
import { OPENINGS } from '../content/openings.js';
import { ROOMS } from '../content/rooms.js';
import { namesOf } from '../core/checks.js';
import { HEAD, area, clock, length } from '../core/units.js';
import { areaOf, clearRect, isOutside, wallOf, wallsOf } from '../core/walls.js';
import { make, svg } from './dom.js';

const button = (className, text, onclick, more = {}) => make('button', { type: 'button', className, onclick, ...more }, text);
const mark = (ok) => make('span', { className: 'mark' }, svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: ok === null ? 'M8 12h8' : ok ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 7l10 10M17 7L7 17' })));

function slider(label, value, { min, max, step, show, set }) {
  const output = make('output', {}, show(value));
  const input = make('input', { type: 'range', min, max, step, value, ariaLabel: label });
  const fill = () => input.style.setProperty('--at', `${((input.value - min) / (max - min)) * 100}%`);
  fill();
  input.addEventListener('input', () => {
    output.textContent = show(Number(input.value));
    fill();
    set(Number(input.value), false);
  });
  input.addEventListener('change', () => set(Number(input.value), true));
  return make('div', { className: 'field' }, make('label', {}, label, output), input);
}

export class Panel {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.tab = 'checks';
    this.open = null;
  }

  render() {
    const { root, app } = this;
    const held = document.activeElement?.dataset?.key;
    const inside = root.contains(document.activeElement);
    const scroll = root.scrollTop;
    const body = app.selected ? this.selection() : this.home();
    root.replaceChildren(...body.filter(Boolean));
    // Everything here is made anew each time, so each control is known by a name of its own.
    const seen = {};
    for (const one of root.querySelectorAll('button, input, select')) {
      const name = one.dataset.key ?? (one.getAttribute('aria-label') || one.textContent);
      seen[name] = (seen[name] ?? 0) + 1;
      one.dataset.key = `${name} ${seen[name]}`;
    }
    if (inside) ([...root.querySelectorAll('[data-key]')].find((one) => one.dataset.key === held && !one.disabled) ?? root).focus({ preventScroll: true });
    root.scrollTop = scroll;
    app.peek(app.selected ? root.querySelector('h2').textContent : null);
  }

  // -------------------------------------------------------------- nothing selected

  home() {
    const tabs = make('div', { className: 'seg', role: 'group', ariaLabel: 'Panel' });
    for (const [id, name] of [['checks', 'Checks'], ['furnish', 'Furnish'], ['briefs', 'Challenges']]) {
      const one = button('', name, () => {
        this.tab = id;
        this.app.point(null);
        this.render();
        this.root.scrollTop = 0;
      });
      one.setAttribute('aria-pressed', String(this.tab === id));
      one.dataset.key = `tab-${id}`;
      tabs.append(one);
    }
    return [tabs, ...{ checks: () => this.checks(), furnish: () => this.furnish(), briefs: () => this.briefs() }[this.tab]()];
  }

  facts() {
    const { app } = this;
    const { report, plan, metric } = app;
    const shown = report.results.filter(({ skip }) => !skip);
    const good = shown.filter(({ ok }) => ok).length;
    const list = make('dl', { className: 'facts' });
    for (const [name, value, kind] of [['Floor', area(app.floor, metric)], ['Rooms', plan.rooms.length], ['Checks', `${good} of ${shown.length}`, good === shown.length ? 'good' : 'bad']]) {
      list.append(make('div', {}, make('dt', {}, name), make('dd', { className: kind ?? '' }, String(value))));
    }
    return list;
  }

  checks() {
    const { app } = this;
    const list = make('ul', { className: 'checks' });
    // What needs work comes first.
    for (const one of [...app.report.results].sort((a, b) => a.ok - b.ok || a.skip - b.skip)) {
      const row = make('li', { className: `${one.ok ? 'ok' : 'no'} ${one.skip ? 'skip-check' : ''} ${this.open === one.id ? 'open' : ''}` });
      const text = one.more ? `${one.text} And ${one.more} more.` : one.text;
      const act = make('button', { type: 'button', onclick: () => {
        this.open = this.open === one.id ? null : one.id;
        app.point(this.open && !one.ok ? one : null);
        this.render();
      } }, mark(one.skip ? null : one.ok), make('strong', {}, one.title), make('p', {}, text));
      act.setAttribute('aria-label', `${one.title}: ${one.skip ? 'not checked' : one.ok ? 'passes' : 'needs work'}. ${text}`);
      act.dataset.key = `check-${one.id}`;
      row.append(act);
      list.append(row);
    }
    const rooms = make('div', { className: 'chips' });
    const names = namesOf(app.plan);
    for (const room of app.plan.rooms) rooms.append(button('pill', names[room.id], () => app.select({ type: 'room', id: room.id })));
    return [this.facts(), list, make('h3', {}, 'Rooms'), rooms, this.foot()];
  }

  foot() {
    const { app } = this;
    const units = button('pill', app.metric ? 'In Feet' : 'In Meters', () => app.setMetric(!app.metric));
    units.dataset.key = 'units';
    const link = button('pill', 'Copy Link', () => app.copyLink(link));
    link.dataset.key = 'link';
    const save = button('pill', 'Save Plan', () => app.saveSheet());
    save.dataset.key = 'save';
    return make('div', { className: 'row thirds' }, link, save, units);
  }

  furnish() {
    const { app } = this;
    const parts = [make('p', {}, 'Tap to add, then drag it into place.')];
    for (const group of new Set(Object.values(CATALOG).map((one) => one.group))) {
      const chips = make('div', { className: 'chips' });
      for (const [kind, one] of Object.entries(CATALOG)) if (one.group === group) chips.append(button('pill', one.name, () => app.add(kind)));
      parts.push(make('h3', {}, group), chips);
    }
    parts.push(make('div', { className: 'row' }, button('pill danger', 'Clear All Furniture', () => app.clear(), { disabled: !app.plan.items.length })));
    return parts;
  }

  briefs() {
    const { app } = this;
    if (!app.brief) {
      const list = make('div', { className: 'briefs' });
      for (const one of app.briefs) {
        const row = make('button', { type: 'button', onclick: () => app.startBrief(one) }, make('strong', {}, one.name));
        if (app.solved.has(one.id)) row.append(mark(true));
        row.append(make('p', {}, one.text));
        list.append(row);
      }
      return [list];
    }
    const { brief, goals } = app;
    const list = make('ul', { className: 'goals' });
    for (const { text, ok } of goals) list.append(make('li', { className: ok ? 'ok' : 'no' }, mark(ok), make('span', {}, text, make('span', { className: 'hide' }, ok ? ' (done)' : ' (not yet)'))));
    const won = goals.every(({ ok }) => ok);
    return [
      make('h2', {}, brief.name),
      make('p', {}, brief.text),
      list,
      won ? make('p', { className: 'won', role: 'status' }, `Done. ${brief.done}`) : null,
      make('div', { className: 'foot' }, button('pill', 'Start Over', () => app.startBrief(brief, true)), button(won ? 'cta' : 'pill', 'All Challenges', () => app.leaveBrief())),
      won ? make('div', { className: 'foot' }, button('pill', 'Keep This Plan', () => app.leaveBrief(true))) : null,
      won ? null : make('h3', {}, 'Checks'),
      won ? null : this.checks()[1],
    ];
  }

  // -------------------------------------------------------------- something selected

  selection() {
    const { type } = this.app.selected;
    return { room: () => this.room(), wall: () => this.wall(), opening: () => this.opening(), item: () => this.item() }[type]();
  }

  title(text) {
    const done = button('text-button', 'Done', () => this.app.select(null));
    done.dataset.key = 'done';
    return make('div', { className: 'title-row' }, make('h2', {}, text), done);
  }

  /** `why` is what to say when it cannot be done. */
  act(name, change, key, kind = 'pill', why = '') {
    const one = button(kind, name, () => this.app.change(change(), why), {});
    if (key) one.dataset.key = key;
    return one;
  }

  room() {
    const { app } = this;
    const { plan, metric, edit } = app;
    const room = plan.rooms.find(({ id }) => id === app.selected.id);
    const walls = wallsOf(plan.rooms);
    const floor = clearRect(room, walls);
    const sun = app.hours[room.id];
    const kinds = make('select', { ariaLabel: 'Kind of room', onchange: () => app.change(edit.changeRoom(plan, room.id, { type: kinds.value })) });
    for (const [id, { name }] of Object.entries(ROOMS)) kinds.append(make('option', { value: id, selected: id === room.type }, name));
    kinds.dataset.key = 'kind';
    const facts = make('dl', { className: 'facts' });
    for (const [name, value] of [['Size', `${length(floor.x1 - floor.x0, metric)} × ${length(floor.y1 - floor.y0, metric)}`], ['Floor', area(areaOf(floor), metric)]]) facts.append(make('div', {}, make('dt', {}, name), make('dd', {}, value)));
    const inside = make('div', { className: 'chips' });
    const mine = plan.openings.filter((one) => [wallOf(walls, one)].some((wall) => wall.a === room.id || wall.b === room.id));
    for (const one of mine) inside.append(button('pill', OPENINGS[one.kind].name, () => app.select({ type: 'opening', id: one.id })));
    for (const one of plan.items) if (one.x > room.x && one.x < room.x + room.w && one.y > room.y && one.y < room.y + room.h) inside.append(button('pill', CATALOG[one.kind].name, () => app.select({ type: 'item', id: one.id })));
    const sides = make('div', { className: 'chips' });
    for (const wall of walls.filter(({ a, b }) => a === room.id || b === room.id)) sides.append(button('pill', this.wallName(room, wall), () => app.select({ type: 'wall', wall })));
    return [
      this.title(namesOf(plan)[room.id]),
      facts,
      make('p', {}, sun.hours >= 0.17 ? `${sun.hours.toFixed(1)} hours of direct sun on ${app.monthName} 21, between ${clock(sun.first)} and ${clock(sun.last)}.` : `No direct sun on ${app.monthName} 21.`),
      make('div', { className: 'field' }, kinds),
      make('div', { className: 'row' }, this.act('Split Side By Side', () => edit.splitRoom(plan, room.id, 'v'), null, 'pill', 'This room is too narrow to split.'), this.act('Split Top To Bottom', () => edit.splitRoom(plan, room.id, 'h'), null, 'pill', 'This room is too shallow to split.')),
      make('h3', {}, 'Walls'), sides,
      inside.children.length ? make('h3', {}, 'In This Room') : null, inside,
      make('div', { className: 'row' }, this.act('Remove Room', () => edit.removeRoom(plan, room.id), null, 'pill danger', 'A home needs at least one room.')),
    ];
  }

  /** By the room on the other side, or by the side of the page when there is none. */
  wallName(room, wall) {
    const other = this.app.plan.rooms.find(({ id }) => id === (wall.a === room.id ? wall.b : wall.a));
    if (other) return `${namesOf(this.app.plan)[other.id]} Wall`;
    return wall.axis === 'v' ? (wall.a === room.id ? 'Right Outside Wall' : 'Left Outside Wall') : wall.a === room.id ? 'Bottom Outside Wall' : 'Top Outside Wall';
  }

  wall() {
    const { app } = this;
    const { plan, metric, edit } = app;
    const { wall } = app.selected;
    const outside = isOutside(wall);
    const name = (id) => namesOf(plan)[id];
    const adds = make('div', { className: 'chips' });
    for (const [kind, { name: words, only }] of Object.entries(OPENINGS)) {
      if (only && (only === 'outside') !== outside) continue;
      adds.append(this.act(words, () => {
        const next = edit.addOpening(plan, wall, kind, (wall.from + wall.to) / 2);
        if (next) app.selected = { type: 'opening', id: next.openings.at(-1).id };
        return next;
      }, null, 'pill', 'There is no space for that in this wall.'));
    }
    return [
      this.title(outside ? 'Outside Wall' : 'Inside Wall'),
      make('p', {}, `${length(wall.to - wall.from, metric)} long. ${outside ? `The ${name(wall.a ?? wall.b)} is behind it.` : `Between the ${name(wall.a)} and the ${name(wall.b)}.`} Drag it to move it.`),
      make('h3', {}, 'Put In It'), adds,
      outside ? make('h3', {}, 'Build') : null,
      outside ? make('div', { className: 'chips' }, this.act('Add A Room Here', () => {
        const next = edit.addRoom(plan, wall);
        if (next) app.selected = { type: 'room', id: next.rooms.at(-1).id };
        return next;
      }, null, 'pill', 'Another room is in the way.')) : null,
    ];
  }

  opening() {
    const { app } = this;
    const { plan, metric, edit } = app;
    const one = plan.openings.find(({ id }) => id === app.selected.id);
    const { name, least } = OPENINGS[one.kind];
    const step = one.kind === 'door' ? 2 : 6;
    const wall = wallOf(wallsOf(plan.rooms), one);
    const show = (value) => length(value, metric);
    const outsideDoor = one.kind === 'door' && isOutside(wall);
    return [
      this.title(outsideDoor ? 'Outside Door' : name),
      make('p', {}, 'Drag it along the wall.'),
      slider('Width', one.width, { min: least, max: edit.widest(plan, one.id, step), step, show, set: (width, done) => app.try((base) => edit.resizeOpening(base, one.id, { width }), done) }),
      one.kind === 'window' ? slider('Sill Height', one.sill, { min: 0, max: HEAD - 24, step: 6, show, set: (sill, done) => app.try((base) => edit.resizeOpening(base, one.id, { sill }), done) }) : null,
      this.rowOf(one, edit, plan),
    ];
  }

  rowOf(one, edit, plan) {
    const row = make('div', { className: 'row' });
    if (one.kind === 'door') row.append(this.act('Flip', () => edit.flipOpening(plan, one.id), 'flip'));
    row.append(this.act('Remove', () => edit.removeOpening(plan, one.id), null, 'pill danger'));
    return row;
  }

  item() {
    const { app } = this;
    const { plan, metric, edit } = app;
    const one = plan.items.find(({ id }) => id === app.selected.id);
    const { name, w, d } = CATALOG[one.kind];
    return [
      this.title(name),
      make('p', {}, `${length(w, metric)} wide, ${length(d, metric)} deep. Drag it, or use the arrow keys.`),
      make('div', { className: 'row' }, this.act('Turn', () => edit.turnItem(plan, one.id), 'turn'), this.act('Remove', () => edit.removeItem(plan, one.id), null, 'pill danger')),
    ];
  }
}
