// Undo and redo. Plans are never changed in place, so a list of them is enough.

const LIMIT = 80;

export class History {
  constructor(first) {
    this.list = [first];
    this.at = 0;
  }

  get now() {
    return this.list[this.at];
  }

  push(plan) {
    if (plan === this.now) return;
    this.list = [...this.list.slice(Math.max(0, this.at + 1 - LIMIT), this.at + 1), plan];
    this.at = this.list.length - 1;
  }

  undo() {
    this.at = Math.max(0, this.at - 1);
    return this.now;
  }

  redo() {
    this.at = Math.min(this.list.length - 1, this.at + 1);
    return this.now;
  }

  get canUndo() {
    return this.at > 0;
  }

  get canRedo() {
    return this.at < this.list.length - 1;
  }
}
