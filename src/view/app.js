// Ties the plan, the 3D view, the drawing and the panel together. The plan is the only
// thing that is ever edited; everything on the page is worked out from it again.

import { BRIEFS } from '../content/briefs.js';
import { CATALOG } from '../content/catalog.js';
import { HOMES } from '../content/homes.js';
import { MONTHS, PLACES } from '../content/places.js';
import { check, doorstep, frontDoor, namesOf } from '../core/checks.js';
import * as edit from '../core/edit.js';
import { History } from '../core/history.js';
import { readPlan, writePlan } from '../core/link.js';
import { Grid, barriers, obstacles } from '../core/paths.js';
import { onLevel, pick } from '../core/pick.js';
import { DAYS, daylight, sunAt, sunHours, toSun } from '../core/sun.js';
import { clock, length, snap } from '../core/units.js';
import { roomAt, wallOf, wallsOf } from '../core/walls.js';
import { stepTo } from '../core/walk.js';
import { $, make } from './dom.js';
import { draw, sheet, totalArea } from './drawing.js';
import { Hands } from './hands.js';
import { Panel } from './panel.js';
import { recall, remember } from './memory.js';
import { EDGE, Stage } from './stage.js';

const VIEWS = [['plan', 'Plan'], ['model', 'Model'], ['house', 'House'], ['walk', 'Walk']];
const PACE = 62; // inches a second
const LETTER = 12.5; // pixels, for the words on the plan

export class App {
  constructor() {
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.edit = edit;
    this.briefs = BRIEFS;
    const saved = recall();
    this.metric = saved.metric;
    this.solved = new Set(saved.solved);
    this.brief = null;
    this.selected = null;
    this.faults = null;
    this.view = 'plan';
    this.cut = 48;
    this.month = 5;
    this.city = 'nyc';
    this.minute = 16 * 60 + 30;
    this.keys = new Set();
    this.route = null;
    this.playing = false;
    this.jobs = saved.jobs;
    // A plan from a link goes on top of the one already here, so Undo brings that back.
    const linked = readPlan(location.hash.slice(1));
    this.history = new History(readPlan(saved.plan) ?? HOMES[0].plan);
    if (linked) this.history.push(linked);
    this.guest = linked && writePlan(linked);
    this.plan = this.history.now;
    this.panel = new Panel($('panel'), this);
    try {
      this.stage = new Stage($('view'), { still: this.still, onFrame: (seconds) => this.onFrame(seconds) });
    } catch {
      this.stage = null;
      $('no-3d').hidden = false;
      for (const id of ['play', 'time']) $(id).disabled = true;
    }
    this.controls();
    this.measure();
    this.refresh();
    this.setSun();
    this.show('plan', true);
    if (this.stage) setTimeout(() => this.view === 'plan' && !this.touched && this.show('model'), this.still ? 0 : 1300);
    addEventListener('resize', () => this.measure());
    new ResizeObserver(() => this.measure()).observe($('bar'));
    addEventListener('hashchange', () => {
      const next = readPlan(location.hash.slice(1));
      if (next && writePlan(next) !== writePlan(this.plan)) {
        this.leaveBrief();
        this.select(null);
        this.guest = writePlan(next);
        this.change(next);
      }
    });
  }

  // ------------------------------------------------------------------- controls

  controls() {
    for (const [id, name] of VIEWS) {
      const one = make('button', { type: 'button', onclick: () => {
        this.touched = true;
        this.show(id);
      } }, name);
      one.dataset.view = id;
      one.disabled = !this.stage && id !== 'plan';
      $('views').append(one);
    }
    $('homes').append(make('option', { value: '' }, 'Start From'), ...HOMES.map(({ id, name }) => make('option', { value: id }, name)));
    $('homes').addEventListener('change', () => {
      const home = HOMES.find(({ id }) => id === $('homes').value);
      $('homes').value = '';
      if (!home) return;
      this.leaveBrief();
      this.select(null);
      this.change(home.plan);
    });
    $('month').append(...MONTHS.map((name, i) => make('option', { value: i }, name)));
    $('city').append(...PLACES.map(({ id, name }) => make('option', { value: id }, name)));
    $('month').addEventListener('change', () => this.setSun({ month: Number($('month').value) }));
    $('city').addEventListener('change', () => this.setSun({ city: $('city').value }));
    $('time').addEventListener('input', () => {
      const minute = Number($('time').value);
      this.play(false);
      this.toModel();
      this.setSun({ minute }, false);
    });
    $('north').addEventListener('input', () => this.try((base) => ({ ...base, north: Number($('north').value) }), false));
    $('north').addEventListener('change', () => this.try((base) => ({ ...base, north: Number($('north').value) }), true));
    this.dial();
    $('cut').addEventListener('input', () => {
      this.cut = Number($('cut').value);
      this.stage?.show('model', { cut: this.cut / 12 });
      this.bar();
    });
    $('play').addEventListener('click', () => {
      this.toModel();
      this.play(!this.playing);
    });
    $('peek').addEventListener('click', () => {
      $('panel').scrollIntoView({ behavior: this.still ? 'auto' : 'smooth', block: 'start' });
      $('panel').focus({ preventScroll: true });
    });
    $('undo').addEventListener('click', () => this.travel('undo'));
    $('redo').addEventListener('click', () => this.travel('redo'));
    $('in').addEventListener('click', () => this.zoom(1.3));
    $('out').addEventListener('click', () => this.zoom(1 / 1.3));
    $('tour').addEventListener('click', () => this.tour());
    new Hands($('view'), {
      grab: (spot, touch) => this.grab(spot, touch),
      drag: (spot) => this.drag(spot),
      drop: (cancel) => this.drop(cancel),
      tap: (spot, touch) => this.tap(spot, touch),
      hover: (spot) => this.hover(spot),
      orbit: (dx, dy) => this.orbit(dx, dy),
      pinch: (factor, dx, dy) => {
        if (this.view === 'walk' || !this.stage) return;
        this.touched = true;
        this.stage.zoomBy(factor, true);
        this.stage.slide(dx, dy);
      },
    });
    addEventListener('keydown', (event) => this.key(event));
    addEventListener('keyup', (event) => this.keys.delete(event.code));
    addEventListener('blur', () => this.keys.clear());
  }

  /** The compass is a slider that can also be turned like a dial. */
  dial() {
    const input = $('north');
    const dial = $('compass');
    const turn = (event) => {
      const box = dial.getBoundingClientRect();
      const angle = (Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY) * 180) / Math.PI;
      input.value = (Math.round(angle / 5) * 5 + 360) % 360;
      input.dispatchEvent(new Event('input'));
    };
    dial.addEventListener('pointerdown', (event) => {
      if (input.disabled) return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      dial.setPointerCapture(event.pointerId);
      turn(event);
    });
    dial.addEventListener('pointermove', (event) => dial.hasPointerCapture(event.pointerId) && turn(event));
    for (const name of ['pointerup', 'pointercancel']) dial.addEventListener(name, (event) => dial.hasPointerCapture(event.pointerId) && input.dispatchEvent(new Event('change')));
  }

  zoom(factor) {
    this.touched = true;
    this.stage?.zoomBy(factor);
  }

  // -------------------------------------------------------------------- changes

  /** Make a change for good. A null plan means it could not be done, and `why` says so. */
  change(next, why = '') {
    this.base = null;
    if (!next) {
      this.shake();
      this.say(why);
      return;
    }
    if (writePlan(next) === writePlan(this.history.now)) {
      this.set(this.history.now);
      this.panel.render();
      return;
    }
    this.touched = true;
    this.history.push(next);
    this.set(next);
    this.refresh();
  }

  /** Try a change while a slider or a finger is still moving. `done` keeps it. */
  try(make, done) {
    this.base ??= this.history.now;
    const next = make(this.base);
    if (next) this.set(next);
    if (!done) return;
    this.base = null;
    this.keep();
    this.refresh();
  }

  /** Add the plan to the history, unless nothing has changed. */
  keep() {
    if (writePlan(this.plan) !== writePlan(this.history.now)) this.history.push(this.plan);
    else this.set(this.history.now);
  }

  travel(way) {
    this.base = null;
    this.set(this.history[way]());
    this.refresh();
  }

  /** Show a plan, without working out the slow things. */
  set(plan) {
    const turned = plan.north !== this.plan.north;
    this.plan = plan;
    this.keepSelection();
    this.stage?.setPlan(plan);
    this.stage?.glow(this.selected);
    if (turned) this.setSun({}, false);
    this.redraw();
    this.bar();
  }

  /** Work out everything that follows from the plan. */
  refresh() {
    const { plan } = this;
    this.report = check(plan, this.metric);
    this.floor = totalArea(plan);
    const { latitude } = PLACES.find(({ id }) => id === this.city);
    this.hours = sunHours(plan, DAYS[this.month], latitude);
    this.monthName = MONTHS[this.month];
    this.judge();
    if (this.faults) this.faults = this.report.results.find(({ id, ok }) => id === this.faults.id && !ok) ?? null;
    this.panel.render();
    if (this.stage && !this.stage.plan) this.stage.setPlan(plan);
    this.stage?.glow(this.selected);
    this.redraw();
    this.bar();
    if (this.view === 'walk') this.solid();
    this.save(writePlan(plan));
    this.fit();
  }

  save(text) {
    if (this.brief) {
      this.jobs[this.brief.id] = text;
      remember({ jobs: this.jobs });
      return;
    }
    // Someone else's plan is only a visit until it is changed.
    if (text === this.guest) return;
    this.guest = null;
    remember({ plan: text });
    if (location.hash) history.replaceState(null, '', location.pathname);
  }

  /** Bring the whole house into view when it has grown or moved. */
  fit() {
    const xs = this.plan.rooms.flatMap(({ x, w }) => [x, x + w]);
    const ys = this.plan.rooms.flatMap(({ y, h }) => [y, y + h]);
    const size = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].join();
    if (size === this.framed) return;
    this.framed = size;
    this.stage?.frame();
  }

  /** A short message over the stage. */
  say(words) {
    clearTimeout(this.quiet);
    $('say').textContent = words;
    if (words) this.quiet = setTimeout(() => ($('say').textContent = ''), 3200);
  }

  /** On a phone the panel is below the stage, so say what is selected and offer the way there. */
  peek(name) {
    $('peek').hidden = !name || this.view === 'walk';
    $('peek').textContent = name ? `Edit ${name}` : '';
  }

  toModel() {
    if (this.view === 'plan' && this.stage) {
      this.touched = true;
      this.show('model');
    }
  }

  keepSelection() {
    const { selected, plan } = this;
    if (!selected) return;
    if (selected.type === 'wall') {
      const same = wallsOf(plan.rooms).find(({ axis, a, b }) => axis === selected.wall.axis && a === selected.wall.a && b === selected.wall.b);
      this.selected = same ? { type: 'wall', wall: same } : null;
      return;
    }
    const list = { room: plan.rooms, opening: plan.openings, item: plan.items }[selected.type];
    if (!list.some(({ id }) => id === selected.id)) this.selected = null;
  }

  select(selected) {
    this.selected = selected;
    this.faults = null;
    this.panel.open = null;
    this.panel.root.scrollTop = 0;
    this.stage?.glow(selected);
    this.panel.render();
    this.redraw();
  }

  /** Point at what a failed check is about. */
  point(fault) {
    this.faults = fault;
    if (fault && this.view !== 'plan' && (fault.rooms.length || fault.items.length || fault.openings.length)) this.show('plan');
    this.redraw();
  }

  shake() {
    if (this.still) return;
    $('panel').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], 220);
  }

  add(kind) {
    const { plan } = this;
    const room = (this.selected?.type === 'room' && plan.rooms.find(({ id }) => id === this.selected.id)) || this.roomFor(kind);
    // Look for a free patch of floor, from the middle out.
    const spots = [];
    for (let i = 1; i < 8; i++) for (let k = 1; k < 8; k++) spots.push([room.x + (room.w * i) / 8, room.y + (room.h * k) / 8]);
    spots.sort((p, q) => Math.hypot(p[0] - room.x - room.w / 2, p[1] - room.y - room.h / 2) - Math.hypot(q[0] - room.x - room.w / 2, q[1] - room.y - room.h / 2));
    let best = null;
    for (const [x, y] of spots) {
      const next = edit.addItem(plan, kind, x, y);
      const mine = next.items.at(-1).id;
      const fault = check(next).results.find(({ id }) => id === 'furniture');
      best ??= next;
      if (!fault.items.includes(mine)) {
        best = next;
        break;
      }
    }
    this.selected = { type: 'item', id: best.items.at(-1).id };
    this.change(best);
  }

  /** Where a piece of furniture most likely belongs. */
  roomFor(kind) {
    const { plan } = this;
    return plan.rooms.find(({ type }) => type === CATALOG[kind].group.toLowerCase()) ?? [...plan.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[0];
  }

  clear() {
    this.change({ ...this.plan, items: [] });
  }

  // ------------------------------------------------------------------ challenges

  startBrief(brief, fresh = false) {
    this.brief = brief;
    this.selected = null;
    this.faults = null;
    this.panel.tab = 'briefs';
    this.before ??= { history: this.history, month: this.month, city: this.city, minute: this.minute };
    this.history = new History((!fresh && readPlan(this.jobs[brief.id] ?? '')) || brief.start());
    this.month = brief.month ?? this.month;
    this.city = brief.city ?? this.city;
    this.minute = 13 * 60 + 30;
    this.set(this.history.now);
    this.setSun();
    this.refresh();
    if (this.view === 'walk') this.show('model');
  }

  /** @param keep take the plan along */
  leaveBrief(keep = false) {
    if (!this.brief) return;
    this.brief = null;
    if (keep) {
      this.before.history.push(this.plan);
      this.panel.tab = 'checks';
    }
    Object.assign(this, this.before);
    this.before = null;
    this.selected = null;
    this.set(this.history.now);
    this.setSun({}, false);
    this.refresh();
  }

  judge() {
    if (!this.brief) return;
    const facts = { plan: this.plan, report: this.report, hours: this.hours };
    this.goals = this.brief.goals.map(({ text, ok }) => ({ text, ok: ok(facts) }));
    if (this.goals.every(({ ok }) => ok) && !this.solved.has(this.brief.id)) {
      this.solved.add(this.brief.id);
      remember({ solved: [...this.solved] });
    }
  }

  // ------------------------------------------------------------------------ sun

  setSun(change = {}, slow = true) {
    Object.assign(this, change);
    const { latitude } = PLACES.find(({ id }) => id === this.city);
    const place = sunAt(DAYS[this.month], this.minute / 60, latitude);
    this.stage?.setSun(toSun(place, this.plan.north), place.altitude);
    if (slow && this.report) this.refresh();
    this.bar();
  }

  play(on) {
    this.playing = on;
    if (on) {
      const { latitude } = PLACES.find(({ id }) => id === this.city);
      const { rise, set } = daylight(DAYS[this.month], latitude);
      this.day = rise === null ? [0, 24] : [Math.max(0, rise - 0.7), Math.min(24, set + 0.9)];
      if (this.minute / 60 >= this.day[1] - 0.2 || this.minute / 60 < this.day[0]) this.minute = this.day[0] * 60;
      this.stage?.wake();
    }
    this.bar();
  }

  /** Bring every control in line. */
  bar() {
    const fill = (id, value, low, high) => {
      $(id).value = value;
      $(id).style.setProperty('--at', `${((value - low) / (high - low)) * 100}%`);
    };
    fill('time', Math.min(1439, this.minute), 0, 1439);
    fill('cut', this.cut, 0, 108);
    $('time-text').textContent = clock(this.minute / 60);
    $('time').setAttribute('aria-valuetext', clock(this.minute / 60));
    $('cut-text').textContent = length(this.cut, this.metric);
    $('cut').setAttribute('aria-valuetext', length(this.cut, this.metric));
    $('month').value = this.month;
    $('city').value = this.city;
    $('north').value = this.plan.north;
    $('needle').setAttribute('transform', `rotate(${this.plan.north})`);
    $('play').setAttribute('aria-pressed', String(this.playing));
    $('play').setAttribute('aria-label', this.playing ? 'Pause the day' : 'Play the day');
    $('undo').disabled = !this.history.canUndo;
    $('redo').disabled = !this.history.canRedo;
    for (const id of ['north', 'city', 'month']) $(id).disabled = Boolean(this.brief?.locks?.includes(id));
    for (const one of $('views').children) one.setAttribute('aria-pressed', String(one.dataset.view === this.view));
  }

  // ---------------------------------------------------------------------- views

  show(view, jump = false) {
    if (!this.stage && view !== 'plan') return;
    const lab = $('lab');
    this.view = view;
    this.setRoute(null);
    lab.dataset.view = view;
    lab.classList.remove('settled');
    clearTimeout(this.settling);
    if (view === 'plan') this.settling = setTimeout(() => lab.classList.add('settled'), jump ? 0 : 700);
    if (view === 'walk') {
      this.selected = null;
      this.solid();
      this.enter();
      this.panel.render();
    }
    $('where').hidden = view !== 'walk';
    $('walk-help').textContent = matchMedia('(pointer: coarse)').matches ? 'Tap the floor to walk there. Drag to look.' : 'Arrow keys or WASD to walk. Drag to look. Click the floor to go there.';
    if (this.stage) {
      this.free = this.space() ?? this.free;
      this.stage.free = this.free;
      this.stage.show(view, { cut: this.cut / 12, jump });
      this.stage.glow(this.selected);
    }
    this.redraw();
    this.bar();
  }

  measure() {
    const free = this.space();
    if (!free) return;
    this.free = free;
    this.stage?.setFree(free);
    this.redraw();
  }

  /** The part of the stage that is not under a panel. */
  space() {
    const stage = $('stage').getBoundingClientRect();
    if (!stage.width) return null;
    const over = getComputedStyle($('panel')).position === 'absolute';
    const pad = over ? 14 : 8;
    let free = { left: pad, top: pad, width: stage.width - 2 * pad, height: stage.height - 2 * pad };
    if (over) {
      const top = $('views').getBoundingClientRect().bottom - stage.top + pad;
      const bottom = $('bar').getBoundingClientRect().top - stage.top - pad;
      const left = $('bar').getBoundingClientRect().left - stage.left;
      const right = $('panel').getBoundingClientRect().left - stage.left - pad;
      free = { left, top, width: right - left, height: Math.max(120, bottom - top) };
    }
    if (!this.stage) free.height -= 48; // for the note about WebGL
    return free;
  }

  /** Draw the plan over the model, to the same scale. */
  redraw() {
    const drawing = $('drawing');
    if (this.view !== 'plan' || !this.report) return;
    const box = this.stage?.size ? this.stage.box : this.flatBox();
    drawing.setAttribute('viewBox', `${box.x} ${box.y} ${box.width} ${box.height}`);
    drawing.replaceChildren(...draw(this.plan, { text: LETTER / box.scale, metric: this.metric, marks: { selected: this.selected, faults: this.faults }, hours: this.hours }));
  }

  /** Without WebGL there is no camera, so work out the frame here. */
  flatBox() {
    const { width, height } = $('stage').getBoundingClientRect();
    const xs = this.plan.rooms.flatMap(({ x, w }) => [x, x + w]);
    const ys = this.plan.rooms.flatMap(({ y, h }) => [y, y + h]);
    const { free } = this;
    const scale = Math.min((free.width - 2 * EDGE) / (Math.max(...xs) - Math.min(...xs)), (free.height - 2 * EDGE) / (Math.max(...ys) - Math.min(...ys)));
    const [cx, cy] = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
    return { x: cx - (free.left + free.width / 2) / scale, y: cy - (free.top + free.height / 2) / scale, width: width / scale, height: height / scale, scale };
  }

  // ---------------------------------------------------------------------- hands

  /** A line from the eye through a point of the stage. Without 3D it looks straight down. */
  ray({ x, y }) {
    if (this.stage) return this.stage.ray(x, y);
    const box = this.flatBox();
    return { x: box.x + x / box.scale, y: box.y + y / box.scale, z: 2000, dx: 0, dy: 0, dz: -1 };
  }

  at(spot, touch) {
    const ray = this.ray(spot);
    const perInch = this.stage ? this.stage.box.scale : this.flatBox().scale;
    return { ray, found: pick(this.plan, ray, (this.stage?.cutGoal ?? 0) * 12, (touch ? 12 : 4) / perInch) };
  }

  grab(spot, touch) {
    this.touched = true;
    if (this.view === 'walk' || this.view === 'house') return false; // nothing to take hold of
    const { ray, found } = this.at(spot, touch);
    if (!found || found.type === 'room') return false;
    this.moving = { found, from: onLevel(ray, found.z), base: this.history.now, touch };
    return Boolean(this.moving.from);
  }

  drag(spot) {
    const { found, from, base } = this.moving;
    const now = onLevel(this.ray(spot), found.z);
    if (!now) return;
    if (!this.moving.told) {
      this.moving.told = true;
      this.select(found.type === 'wall' ? { type: 'wall', wall: found.wall } : { type: found.type, id: found.id });
    }
    const [dx, dy] = [now.x - from.x, now.y - from.y];
    let next = null;
    let words = '';
    if (found.type === 'wall') {
      const by = snap(found.wall.axis === 'v' ? dx : dy);
      if (by === this.moving.by) return this.follow(spot);
      this.moving.by = by;
      next = by ? edit.moveWall(base, found.wall, by) ?? base : base;
      this.selected = { type: 'wall', wall: found.wall };
      this.moving.words = this.wallWords(next, found.wall);
    } else if (found.type === 'opening') {
      const one = base.openings.find(({ id }) => id === found.id);
      next = edit.moveOpening(base, found.id, Math.round(one.at + (one.axis === 'v' ? dy : dx)));
      words = next && this.openingWords(next, found.id);
      this.moving.words = words || this.moving.words;
    } else {
      const item = base.items.find(({ id }) => id === found.id);
      next = edit.moveItem(base, found.id, item.x + dx, item.y + dy);
    }
    if (next) {
      this.set(next);
      this.lazy();
    }
    this.follow(spot);
  }

  wallWords(plan, { axis, a, b }) {
    const wide = (id) => {
      const room = plan.rooms.find((one) => one.id === id);
      return room ? length(axis === 'v' ? room.w : room.h, this.metric) : null;
    };
    return [wide(a), wide(b)].filter(Boolean).join('  |  ');
  }

  openingWords(plan, id) {
    const one = plan.openings.find((opening) => opening.id === id);
    const wall = wallOf(wallsOf(plan.rooms), one);
    return `${length(one.at - one.width / 2 - wall.from, this.metric)}  |  ${length(wall.to - one.at - one.width / 2, this.metric)}`;
  }

  /** A label that follows the finger. */
  follow(spot) {
    const tag = $('tag');
    tag.hidden = !this.moving?.words;
    if (tag.hidden) return;
    tag.textContent = this.moving.words;
    const width = $('stage').clientWidth;
    const x = Math.min(width - tag.offsetWidth - 8, Math.max(8, spot.x - tag.offsetWidth / 2));
    tag.style.transform = `translate(${x}px, ${Math.max(8, spot.y - 58)}px)`;
  }

  /** The slower work, a few times a second while something moves. */
  lazy() {
    if (this.later) return;
    this.later = setTimeout(() => {
      this.later = null;
      this.report = check(this.plan, this.metric);
      this.floor = totalArea(this.plan);
      this.judge();
      if (!this.selected) this.panel.render();
    }, 140);
  }

  drop(cancel) {
    $('tag').hidden = true;
    const { base, told } = this.moving ?? {};
    this.moving = null;
    if (!base || (cancel && !told)) return;
    if (cancel) this.set(base);
    else this.keep();
    this.refresh();
  }

  tap(spot, touch) {
    if (this.view === 'walk') {
      const floor = onLevel(this.ray(spot));
      if (floor) this.goTo(floor);
      return;
    }
    if (this.view === 'house') return;
    const { found } = this.at(spot, touch);
    if (!found) return this.select(null);
    this.select(found.type === 'wall' ? { type: 'wall', wall: found.wall } : { type: found.type, id: found.id });
  }

  hover(spot) {
    const { classList } = $('view');
    classList.remove('over', 'wall-v', 'wall-h');
    if (!spot || this.view === 'walk' || this.view === 'house') return;
    const { found } = this.at(spot, false);
    if (!found) return;
    // The pointer shows which way a wall goes, as long as the view is square to it.
    if (found.type === 'wall' && this.view === 'plan') classList.add(`wall-${found.wall.axis}`);
    else classList.add('over');
  }

  orbit(dx, dy) {
    if (!this.stage) return;
    this.touched = true;
    if (this.view === 'plan') this.stage.slide(dx, dy);
    else if (this.view === 'walk') this.turn(dx * 0.0042, dy * 0.0036);
    else this.stage.orbit(dx, dy);
  }

  key(event) {
    const typing = event.target.matches?.('input, select, textarea');
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.code === 'KeyZ') {
      event.preventDefault();
      this.travel(event.shiftKey ? 'redo' : 'undo');
      return;
    }
    if (mod || event.altKey || typing || !this.onStage()) return;
    if (event.code === 'Escape' && this.selected) this.select(null);
    if (this.view === 'walk') {
      if (!/^(Arrow(Up|Down|Left|Right)|Key[WASDQE])$/.test(event.code)) return;
      event.preventDefault();
      this.setRoute(null);
      this.keys.add(event.code);
      this.stage.wake();
      return;
    }
    const { selected, plan } = this;
    if (!selected || event.target.closest?.('button, a') || !['view', ''].includes(event.target.id ?? '')) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.code];
    if (way) {
      event.preventDefault();
      const by = event.shiftKey ? 12 : 1;
      if (selected.type === 'item') {
        this.change(edit.nudgeItem(plan, selected.id, way[0] * by, way[1] * by));
      } else if (selected.type === 'opening') {
        const one = plan.openings.find(({ id }) => id === selected.id);
        this.change(edit.moveOpening(plan, one.id, one.at + (one.axis === 'v' ? way[1] : way[0]) * by));
      } else if (selected.type === 'wall') this.change(edit.moveWall(plan, selected.wall, (selected.wall.axis === 'v' ? way[0] : way[1]) * 6));
    }
    if (event.code === 'KeyR' && selected.type === 'item') this.change(edit.turnItem(plan, selected.id));
    if (event.code === 'KeyR' && selected.type === 'opening') this.change(edit.flipOpening(plan, selected.id));
    if (event.code === 'Delete' || event.code === 'Backspace') {
      event.preventDefault();
      if (selected.type === 'item') this.change(edit.removeItem(plan, selected.id));
      if (selected.type === 'opening') this.change(edit.removeOpening(plan, selected.id));
    }
  }

  /** Is the house on screen, or is someone reading further down? */
  onStage() {
    const { top, bottom, height } = $('stage').getBoundingClientRect();
    return Math.min(bottom, innerHeight) - Math.max(top, 0) > height * 0.35;
  }

  // -------------------------------------------------------------------- walking

  solid() {
    this.blocks = [...barriers(this.plan), ...obstacles(this.plan)];
    this.grid = new Grid(this.plan);
  }

  /** Stand inside the front door, past its swing, looking toward the most open side. */
  enter() {
    const { plan } = this;
    const door = frontDoor(plan);
    const { walker } = this.stage;
    const first = plan.rooms[0];
    const want = door ? doorstep(plan, door, -(Math.min(door.width, 42) + 18)) : { x: first.x + first.w / 2, y: first.y + first.h / 2 };
    const free = this.grid.nearest(want.x, want.y, 48, ({ x, y }) => roomAt(plan.rooms, x, y));
    const spot = free < 0 ? want : this.grid.point(free);
    const room = roomAt(plan.rooms, spot.x, spot.y);
    const to = room ? this.openest(room) : spot;
    Object.assign(walker, { x: spot.x, y: spot.y, yaw: Math.atan2(spot.x - to.x, spot.y - to.y), pitch: -0.06 });
    this.tellRoom();
  }

  openest(room) {
    const walls = wallsOf(this.plan.rooms);
    const open = this.plan.openings.filter(({ kind }) => kind === 'open').map((one) => ({ one, wall: wallOf(walls, one) })).find(({ wall }) => wall.a === room.id || wall.b === room.id);
    if (!open) return { x: room.x + room.w / 2, y: room.y + room.h / 2 };
    const other = this.plan.rooms.find(({ id }) => id === (open.wall.a === room.id ? open.wall.b : open.wall.a));
    return { x: other.x + other.w / 2, y: other.y + other.h / 2 };
  }

  turn(yaw, pitch) {
    const { walker } = this.stage;
    walker.yaw += yaw;
    walker.pitch = Math.min(0.9, Math.max(-0.9, walker.pitch + pitch));
    if (this.route) this.route.look = false;
    this.stage.wake();
  }

  setRoute(route) {
    this.route = route;
    $('tour').textContent = route?.tour ? 'Stop The Tour' : 'Take The Tour';
  }

  /** @param more the stops after this one  @param tour whether this is part of a tour */
  goTo(point, more = [], tour = false) {
    const { walker } = this.stage;
    const path = this.grid.route(walker, point);
    if (!path) return false;
    this.setRoute({ path, next: 1, look: true, more, tour });
    this.stage.wake();
    return true;
  }

  /** Visit every room, nearest first. */
  tour() {
    if (this.view !== 'walk') this.show('walk');
    if (this.route?.tour) {
      this.setRoute(null);
      return;
    }
    this.enter();
    const { closest } = this.report;
    const stops = this.plan.rooms.filter(({ id }) => closest[id] !== undefined && closest[id] < Infinity).sort((a, b) => closest[a.id] - closest[b.id]).map((room) => ({ x: room.x + room.w / 2, y: room.y + room.h / 2 }));
    if (!stops.length || !this.goTo(stops[0], stops.slice(1), true)) this.say('The tour starts at the front door. Add one first.');
  }

  tellRoom() {
    const { walker } = this.stage;
    const room = roomAt(this.plan.rooms, walker.x, walker.y);
    const words = room ? namesOf(this.plan)[room.id] : 'Outside';
    if ($('where').textContent !== words) $('where').textContent = words;
  }

  walk(seconds) {
    const { walker } = this.stage;
    const { keys, route } = this;
    const held = (...codes) => (codes.some((code) => keys.has(code)) ? 1 : 0);
    const turn = held('ArrowLeft', 'KeyQ') - held('ArrowRight', 'KeyE');
    const ahead = held('ArrowUp', 'KeyW') - held('ArrowDown', 'KeyS');
    const side = held('KeyD') - held('KeyA');
    if (turn || ahead || side) {
      walker.yaw += turn * 1.9 * seconds;
      const step = (PACE * seconds) / (ahead && side ? Math.SQRT2 : 1);
      const [s, c] = [Math.sin(walker.yaw), Math.cos(walker.yaw)];
      Object.assign(walker, stepTo(walker, (-s * ahead + c * side) * step, (-c * ahead - s * side) * step, this.blocks));
      this.tellRoom();
      return true;
    }
    if (!route) return false;
    const goal = route.path[route.next];
    if (!goal) return this.arrive(seconds);
    const [dx, dy] = [goal.x - walker.x, goal.y - walker.y];
    const away = Math.hypot(dx, dy);
    if (route.look && away > 4) {
      const want = Math.atan2(-dx, -dy);
      let by = want - walker.yaw;
      by -= Math.round(by / (2 * Math.PI)) * 2 * Math.PI;
      walker.yaw += by * (1 - Math.exp(-4.2 * seconds));
      // Do not march sideways: slow down until roughly facing the way.
      route.pace = (route.pace ?? 0) + (Math.max(0.12, Math.cos(Math.min(1.5, Math.abs(by)))) - (route.pace ?? 0)) * (1 - Math.exp(-6 * seconds));
    }
    const step = Math.min(away, PACE * 1.15 * (route.pace ?? 1) * seconds);
    if (away < 1.5) route.next++;
    else Object.assign(walker, { x: walker.x + (dx / away) * step, y: walker.y + (dy / away) * step });
    walker.pitch += (-0.05 - walker.pitch) * (route.look ? 1 - Math.exp(-2 * seconds) : 0);
    this.tellRoom();
    return true;
  }

  /** At each stop of the tour, look around before moving on. */
  arrive(seconds) {
    const { route } = this;
    if (!route.tour) {
      this.setRoute(null);
      return false;
    }
    route.wait = (route.wait ?? 0) + seconds;
    if (!this.still) this.stage.walker.yaw += 0.66 * seconds;
    if (route.wait < 2) return true;
    const [next, ...more] = route.more;
    if (next && this.goTo(next, more, true)) return true;
    this.setRoute(null);
    return false;
  }

  // --------------------------------------------------------------------- frames

  onFrame(seconds) {
    let busy = false;
    if (this.playing) {
      this.minute += seconds * ((this.day[1] - this.day[0]) * 60) / 13;
      if (this.minute >= this.day[1] * 60) {
        this.minute = this.day[1] * 60;
        this.playing = false;
      }
      this.setSun({}, false);
      busy = true;
    }
    if (this.view === 'walk') busy = this.walk(Math.min(seconds, 0.1)) || busy;
    if (this.view === 'plan' && this.stage?.size) {
      const { x, y, width } = this.stage.box;
      const key = `${x.toFixed(1)} ${y.toFixed(1)} ${width.toFixed(1)}`;
      if (key !== this.drawn) {
        this.drawn = key;
        this.redraw();
      }
    }
    return busy;
  }

  // ---------------------------------------------------------------------- files

  setMetric(metric) {
    this.metric = metric;
    remember({ metric });
    this.refresh();
  }

  async copyLink(button) {
    const link = `${location.origin}${location.pathname}#${writePlan(this.plan)}`;
    try {
      await navigator.clipboard.writeText(link);
      button.textContent = 'Copied';
    } catch {
      history.replaceState(null, '', link);
      button.textContent = 'In The Address Bar';
    }
    setTimeout(() => (button.textContent = 'Copy Link'), 1800);
  }

  saveSheet() {
    const link = make('a', { href: URL.createObjectURL(new Blob([sheet(this.plan, { title: 'Floor Plan', metric: this.metric })], { type: 'image/svg+xml' })), download: 'floor-plan.svg' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
}
