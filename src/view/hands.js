// Mouse and fingers on the stage. One finger drags what is under it, or turns the view.
// Two fingers zoom and slide. A tap selects.

const TAP = 6; // pixels

export class Hands {
  /** @param on { grab, drag, drop, tap, orbit, pinch, hover } */
  constructor(canvas, on) {
    this.canvas = canvas;
    this.on = on;
    this.fingers = new Map();
    canvas.addEventListener('pointerdown', (event) => this.down(event));
    canvas.addEventListener('pointermove', (event) => this.move(event));
    for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, (event) => this.up(event));
    canvas.addEventListener('pointerleave', () => on.hover(null));
    canvas.addEventListener('wheel', (event) => {
      if (!event.ctrlKey && !event.metaKey) return; // a plain wheel scrolls the page
      event.preventDefault();
      on.pinch(Math.exp(-event.deltaY * 0.01), 0, 0);
    }, { passive: false });
  }

  spot(event) {
    const box = this.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  down(event) {
    if (event.button) return;
    const spot = this.spot(event);
    this.canvas.setPointerCapture(event.pointerId);
    this.fingers.set(event.pointerId, spot);
    if (this.fingers.size === 1) {
      this.start = spot;
      this.last = spot;
      this.moved = false;
      this.held = this.on.grab(spot, event.pointerType !== 'mouse');
      this.canvas.classList.add('grabbing');
    } else if (this.held) {
      this.on.drop(true);
      this.held = false;
      this.moved = true;
    }
  }

  move(event) {
    const spot = this.spot(event);
    if (!this.fingers.has(event.pointerId)) {
      if (event.pointerType === 'mouse') this.on.hover(spot);
      return;
    }
    const before = [...this.fingers.values()];
    this.fingers.set(event.pointerId, spot);
    if (this.fingers.size === 2) {
      const after = [...this.fingers.values()];
      const wide = ([p, q]) => Math.hypot(p.x - q.x, p.y - q.y);
      const middle = ([p, q]) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      this.moved = true;
      this.on.pinch(wide(after) / Math.max(1, wide(before)), middle(after).x - middle(before).x, middle(after).y - middle(before).y);
      return;
    }
    if (!this.moved && Math.hypot(spot.x - this.start.x, spot.y - this.start.y) < TAP) return;
    this.moved = true;
    if (this.held) this.on.drag(spot);
    else this.on.orbit(spot.x - this.last.x, spot.y - this.last.y);
    this.last = spot;
  }

  up(event) {
    if (!this.fingers.delete(event.pointerId)) return;
    if (this.fingers.size) {
      [this.last] = this.fingers.values(); // the finger that is left carries on from where it is
      return;
    }
    this.canvas.classList.remove('grabbing');
    if (this.held) this.on.drop(event.type === 'pointercancel' || !this.moved);
    if (!this.moved && event.type === 'pointerup') this.on.tap(this.start, event.pointerType !== 'mouse');
    this.held = false;
  }
}
