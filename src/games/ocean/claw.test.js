import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAW, createClaw, findTarget, pressClaw, stepClaw, clawExtent, resetClaw } from './claw.js';

const DT = 1 / 60;
const sub = (y = -10) => ({ x: 0, y, z: 0, yaw: 0 }); // 앞 = +z
const item = (x, y, z, extra = {}) => ({ uid: Math.random(), type: 'shell', x, y, z, stuck: 0, taken: false, ...extra });
// 한 사이클(press→idle)을 돌리며 이벤트 모음
const cycle = (claw, s, items) => {
  const ev = { grabbed: [], tugged: [], t: 0 };
  assert.equal(pressClaw(claw, s, items), true);
  for (let i = 0; i < 300; i++) {
    const e = stepClaw(claw, DT);
    ev.t += DT;
    if (e.grabbed) ev.grabbed.push(e.grabbed);
    if (e.tugged) ev.tugged.push(e.tugged);
    if (e.done) return ev;
  }
  throw new Error('끝나지 않음');
};

test('범위 안 가장 가까운 물건을 고른다', () => {
  const a = item(0, -14, 1), b = item(0, -15.5, 1);
  const r = findTarget(sub(), [b, a]);
  assert.equal(r.item, a);
  assert.equal(r.hint, false);
});

test('너무 높으면 hint', () => {
  const r = findTarget(sub(-3), [item(1, -15, 1)]);
  assert.equal(r.hint, true);
});

test('범위·힌트 밖이면 null', () => {
  assert.equal(findTarget(sub(), [item(20, -12, 0)]), null);
  assert.equal(findTarget(sub(), []), null);
});

test('아무것도 없으면 miss로 1.5초 후 idle', () => {
  const c = createClaw();
  const ev = cycle(c, sub(), []);
  assert.ok(Math.abs(ev.t - (CLAW.tExtend + CLAW.tGrab + CLAW.tRetract)) < 0.05);
  assert.ok(Math.abs(ev.t - 1.5) < 0.05);
  assert.equal(ev.grabbed.length, 0);
  assert.equal(c.phase, 'idle');
});

test('take: grab 단계에서 taken=true, grabbed 한 번만 반환', () => {
  const c = createClaw();
  const it = item(0, -12, 1);
  const ev = cycle(c, sub(), [it]);
  assert.deepEqual(ev.grabbed, [it]);
  assert.equal(it.taken, true);
});

test('busy 중 press 무시', () => {
  const c = createClaw();
  pressClaw(c, sub(), []);
  stepClaw(c, 0.2);
  const phase = c.phase, t = c.t;
  assert.equal(pressClaw(c, sub(), []), false);
  assert.equal(c.phase, phase);
  assert.equal(c.t, t);
});

test('박힌 물건은 stuck 번째 누름에 뽑힌다', () => {
  for (const stuck of [3, 2]) {
    const c = createClaw();
    const it = item(0, -12, 1, { type: 'chest', stuck });
    for (let n = 1; n < stuck; n++) {
      const ev = cycle(c, sub(), [it]);
      assert.deepEqual(ev.tugged, [it]);
      assert.equal(ev.grabbed.length, 0);
      assert.equal(it.taken, false);
    }
    const last = cycle(c, sub(), [it]);
    assert.deepEqual(last.grabbed, [it]);
    assert.equal(it.taken, true);
  }
});

test('resetClaw는 즉시 idle, 그 후 press 가능', () => {
  const c = createClaw();
  pressClaw(c, sub(), [item(0, -12, 1)]);
  stepClaw(c, 0.3);
  resetClaw(c);
  assert.equal(c.phase, 'idle');
  assert.equal(c.target, null);
  assert.equal(clawExtent(c), 0);
  assert.equal(pressClaw(c, sub(), []), true);
});

test('taken인 물건은 대상이 아니다', () => {
  assert.equal(findTarget(sub(), [item(0, -12, 1, { taken: true })]), null);
});

test('clawExtent는 뻗을 때 0→1, 올릴 때 1→0', () => {
  const c = createClaw();
  pressClaw(c, sub(), []);
  stepClaw(c, CLAW.tExtend / 2);
  assert.ok(clawExtent(c) > 0.2 && clawExtent(c) < 0.8);
  stepClaw(c, CLAW.tExtend / 2 + 0.01);
  assert.equal(clawExtent(c), 1);
});
