import test from 'node:test';
import assert from 'node:assert/strict';
import { HOMES } from '../src/content/homes.js';
import { BODY, Grid, barriers, obstacles } from '../src/core/paths.js';
import { onLevel, pick, reach } from '../src/core/pick.js';
import { pushOut, stepTo } from '../src/core/walk.js';

const plan = HOMES.find(({ id }) => id === 'two').plan;
const down = (x, y) => ({ x: x * 12, y: y * 12, z: 2000, dx: 0, dy: 0, dz: -1 });
const at = (x, y) => pick(plan, down(x, y), 48);

test('a ray finds the box it goes through, and only that one', () => {
  const box = { x0: 0, x1: 10, y0: 0, y1: 10, z0: 0, z1: 10 };
  assert.equal(reach({ x: 5, y: 5, z: 30, dx: 0, dy: 0, dz: -1 }, box), 20);
  assert.equal(reach({ x: 15, y: 5, z: 30, dx: 0, dy: 0, dz: -1 }, box), Infinity);
  assert.equal(reach({ x: 5, y: 5, z: 30, dx: 0, dy: 0, dz: 1 }, box), Infinity, 'nothing behind the eye');
  assert.equal(reach({ x: 5, y: 5, z: 5, dx: 1, dy: 0, dz: 0 }, box), 0, 'already inside');
});

test('a ray meets the floor, unless it looks up', () => {
  assert.deepEqual(onLevel({ x: 0, y: 0, z: 10, dx: 1, dy: 0, dz: -1 }), { x: 10, y: 0 });
  assert.equal(onLevel({ x: 0, y: 0, z: 10, dx: 1, dy: 0, dz: 0.5 }), null);
});

test('looking straight down, everything is where the plan says it is', () => {
  assert.equal(at(21, 24.5).type, 'room');
  assert.equal(at(21, 26).type, 'opening', 'the front door');
  assert.equal(at(18, 25).type, 'wall');
  const sofa = plan.items.find(({ kind }) => kind === 'sofa');
  assert.equal(at(sofa.x / 12, sofa.y / 12).id, sofa.id);
  const rug = plan.items.find(({ kind }) => kind === 'rug');
  assert.equal(at(rug.x / 12, rug.y / 12 + 2.5).id, rug.id);
  assert.equal(at(-5, -5), null, 'the garden');
});

test('nobody ends up inside a wall or a sofa', () => {
  const blocks = [...barriers(plan), ...obstacles(plan)];
  let spot = { x: 21 * 12, y: 21 * 12 };
  let turn = 1;
  for (let i = 0; i < 4000; i++) {
    turn = (turn * 16807) % 2147483647;
    const angle = (turn / 2147483647) * Math.PI * 2;
    spot = stepTo(spot, Math.cos(angle) * 14, Math.sin(angle) * 14, blocks);
    for (const { x0, x1, y0, y1 } of blocks) assert.ok(!(spot.x > x0 && spot.x < x1 && spot.y > y0 && spot.y < y1), `step ${i}`);
  }
});

test('walking into a wall stops at the wall and slides along it', () => {
  const wall = [{ x0: 100, x1: 106, y0: -1000, y1: 1000 }];
  const after = stepTo({ x: 60, y: 0 }, 100, 50, wall);
  assert.ok(after.x <= 100 - BODY + 1.001 && after.x > 85);
  assert.ok(Math.abs(after.y - 50) < 1);
  assert.deepEqual(pushOut({ x: 0, y: 0 }, wall), { x: 0, y: 0 });
});

test('every home can be walked, room by room, without touching the furniture', () => {
  for (const { name, plan: home } of HOMES) {
    const grid = new Grid(home);
    const solid = obstacles(home);
    const [first, ...rest] = home.rooms.map(({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 }));
    for (const to of rest) {
      const path = grid.route(first, to);
      assert.ok(path, name);
      for (const { x, y } of path) assert.ok(solid.every(({ x0, x1, y0, y1 }) => x < x0 || x > x1 || y < y0 || y > y1), name);
    }
  }
});
