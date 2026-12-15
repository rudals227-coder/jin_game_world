import test from 'node:test';
import assert from 'node:assert/strict';
import { SUB_BRICKS, SUB_ROUND, SUB_COLORS, SUB_ORIGIN } from './subBricks.js';

const COLORS = new Set(Object.values(SUB_COLORS));

test('모든 블록 크기 > 0, color는 SUB_COLORS 값', () => {
  assert.ok(SUB_BRICKS.length > 10);
  for (const b of SUB_BRICKS) {
    assert.ok(b.w > 0 && b.h > 0 && b.d > 0, JSON.stringify(b));
    assert.ok(COLORS.has(b.color), b.color);
  }
  for (const l of SUB_ROUND.lights) assert.ok(COLORS.has(l.color), l.color);
});

test('좌우 대칭 부품은 x가 부호만 반대', () => {
  const [a, b] = SUB_ROUND.sideDucts;
  assert.equal(a.x, -b.x);
  assert.ok(a.x !== 0);
  assert.deepEqual([a.y, a.z, a.r, a.len], [b.y, b.z, b.r, b.len]);
  const xs = SUB_ROUND.lights.map((l) => l.x).sort((p, q) => p - q);
  assert.deepEqual(xs, xs.map((x) => -x).reverse());
});

test('props 3개, 뒤 프로펠러 7날, lights 6개', () => {
  assert.equal(SUB_ROUND.props.length, 3);
  const rear = SUB_ROUND.props.reduce((p, q) => (q.z < p.z ? q : p));
  assert.equal(rear.blades, 7);
  assert.equal(SUB_ROUND.lights.length, 6);
  assert.ok(SUB_ROUND.dome.r > 0);
  assert.ok(SUB_ROUND.pipes.length >= 1 && SUB_ROUND.pipes.every((p) => p.points.length >= 2));
  assert.ok(Number.isFinite(SUB_ORIGIN.x + SUB_ORIGIN.y + SUB_ORIGIN.z));
});
