import test from 'node:test';
import assert from 'node:assert/strict';
import { VORTEX, createVortexState, stepVortex, isSpinning } from './vortex.js';

const DT = 1 / 60;
const V = { uid: 0, x: 0, y: -10, z: 0, dest: { x: 100, y: -20, z: 50, yaw: 1.2 }, secret: false };
const sub = (x, y, z) => ({ x, y, z, yaw: 0, speed: 0, vy: 0 });

test('멀리 있으면 아무 일 없음', () => {
  const st = createVortexState(), s = sub(30, -10, 0);
  for (let i = 0; i < 120; i++) {
    const e = stepVortex(st, s, [V], DT);
    assert.equal(e.captured, null);
  }
  assert.equal(s.x, 30);
});

test('pull 안이면 중심으로 가까워진다', () => {
  const st = createVortexState(), s = sub(7, -10, 0);
  for (let i = 0; i < 60; i++) stepVortex(st, s, [V], DT);
  assert.ok(Math.hypot(s.x, s.y + 10, s.z) < 7 - 0.3);
});

test('capture 안이면 spin, 1.5초 후 dest로 순간이동', () => {
  const st = createVortexState(), s = sub(2, -10, 0);
  let captured = 0, tele = 0, t = 0, teleAt = -1;
  for (let i = 0; i < 180; i++) {
    const e = stepVortex(st, s, [V], DT);
    t += DT;
    if (e.captured) captured++;
    if (e.teleported) { tele++; teleAt = t; }
    if (captured && !tele) assert.ok(isSpinning(st));
  }
  assert.equal(captured, 1);
  assert.equal(tele, 1);
  assert.ok(Math.abs(teleAt - VORTEX.spinTime) < 0.05);
  assert.deepEqual([s.x, s.y, s.z, s.yaw], [V.dest.x, V.dest.y, V.dest.z, V.dest.yaw]);
});

test('도착 후 3초간 다시 안 빨림', () => {
  const W = { uid: 1, x: 100, y: -20, z: 50, dest: { x: 0, y: -40, z: 0, yaw: 0 }, secret: false };
  const st = createVortexState(), s = sub(1, -10, 0);
  let t = 0, tele = -1, again = -1;
  for (let i = 0; i < 60 * 8; i++) {
    const e = stepVortex(st, s, [V, W], DT);
    t += DT;
    if (e.teleported && tele < 0) tele = t;
    else if (e.captured && tele >= 0 && again < 0) again = t;
  }
  assert.ok(tele > 0);
  assert.ok(again - tele >= VORTEX.cooldown - 0.05, `again ${again} tele ${tele}`);
});
