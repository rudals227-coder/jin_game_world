import test from 'node:test';
import assert from 'node:assert/strict';
import { createQualityMonitor } from './quality.js';

const feed = (q, dt, seconds) => {
  let drops = 0;
  for (let t = 0; t < seconds; t += dt) if (q.sample(dt)) drops++;
  return drops;
};

test('steps down after sustained slow frames (two bad 2s windows)', () => {
  const q = createQualityMonitor();
  assert.equal(feed(q, 0.03 + Math.random() * 0.001, 1), 0); // 워밍업 1초 무시
  assert.equal(feed(q, 0.026, 2.05), 0); // 나쁜 창 1개로는 안 내림
  // 지터가 있는 느린 프레임(GPU 과부하)
  let drops = 0;
  for (let i = 0; i < 90; i++) if (q.sample(i % 2 ? 0.02 : 0.034)) drops++;
  assert.equal(drops, 1);
});

test('a single huge dt after app switch never lowers quality', () => {
  const q = createQualityMonitor();
  feed(q, 1 / 60, 3);
  for (let i = 0; i < 5; i++) {
    assert.equal(q.sample(8.5), false); // 백그라운드 복귀
    assert.equal(feed(q, 1 / 60, 3), 0);
  }
});

test('steady 30fps cap (Low Power Mode) is not treated as slow GPU', () => {
  const q = createQualityMonitor();
  assert.equal(feed(q, 1 / 30, 12), 0);
});

test('fast frames never step down; reset restarts warmup', () => {
  const q = createQualityMonitor();
  assert.equal(feed(q, 1 / 60, 10), 0);
  q.reset();
  assert.equal(feed(q, 0.05, 0.9), 0);
});
