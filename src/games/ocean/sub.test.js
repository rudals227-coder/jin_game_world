import test from 'node:test';
import assert from 'node:assert/strict';
import { SUB, createSub, stepSub } from './sub.js';
import { generateSeabed, floorAt, inSecret, zoneAt } from './seabed.js';
import { mulberry32 } from '../jungle/island.js';

const sea = generateSeabed(1);
const DT = 1 / 60;
const run = (sub, input, sec, each) => {
  for (let i = 0; i < Math.round(sec / DT); i++) { stepSub(sub, input, sea, DT); if (each) each(sub); }
};
const NONE = { turn: 0, move: 0, lift: 0 };

test('입력이 없으면 제자리에 떠 있다', () => {
  const s = createSub(sea.spawn);
  const { x, y, z } = s;
  run(s, NONE, 5);
  assert.ok(Math.hypot(s.x - x, s.y - y, s.z - z) < 0.01);
});

test('앞으로 가면 yaw 방향으로 이동하고 최고속을 넘지 않는다', () => {
  const s = createSub({ ...sea.spawn, yaw: 0.7 });
  const { x, z } = s;
  let maxSp = 0;
  run(s, { turn: 0, move: 1, lift: 0 }, 2, (q) => { maxSp = Math.max(maxSp, q.speed); });
  const dx = s.x - x, dz = s.z - z;
  assert.ok(Math.hypot(dx, dz) > 3);
  assert.ok(Math.abs(Math.atan2(dx, dz) - 0.7) < 0.1);
  assert.ok(maxSp <= SUB.maxSpeed + 1e-9);
});

test('왼쪽(turn +1)은 yaw 증가', () => {
  const s = createSub(sea.spawn);
  const y0 = s.yaw;
  run(s, { turn: 1, move: 0, lift: 0 }, 1);
  assert.ok(s.yaw > y0 + 0.3);
});

test('수면 위로 못 나가고 바닥 밑으로 못 들어간다', () => {
  const s = createSub(sea.spawn);
  run(s, { turn: 0, move: 0, lift: 1 }, 10);
  assert.ok(s.y <= SUB.ceiling + 1e-9);
  assert.ok(s.y > SUB.ceiling - 0.2);
  run(s, { turn: 0, move: 0, lift: -1 }, 10);
  assert.ok(s.y >= floorAt(sea, s.x, s.z) + SUB.clearance - 1e-6);
});

test('가장자리 벽은 못 넘는다', () => {
  const s = createSub({ x: 0, y: -6, z: 0, yaw: 0.3 });
  run(s, { turn: 0, move: 1, lift: 0 }, 120);
  assert.ok(Math.hypot(s.x, s.z) < 196);
});

test('비밀 장소 벽은 바깥에서 못 넘는다', () => {
  const sc = sea.secret;
  const a = Math.atan2(sc.x, sc.z); // 맵 중심 쪽에서 접근
  const sx = sc.x - Math.sin(a) * (sc.r + 12), sz = sc.z - Math.cos(a) * (sc.r + 12);
  const s = createSub({ x: sx, y: Math.max(floorAt(sea, sx, sz) + 3, -30), z: sz, yaw: a });
  run(s, { turn: 0, move: 1, lift: 1 }, 60, (q) => assert.equal(inSecret(sea, q.x, q.z), false));
});

test('바위 안으로 들어가지 않는다', () => {
  const r = sea.rocks[0];
  const s = createSub({ x: r.x - 12, y: r.y, z: r.z, yaw: Math.PI / 2 });
  s.y = Math.max(s.y, floorAt(sea, s.x, s.z) + SUB.clearance);
  run(s, { turn: 0, move: 1, lift: 0 }, 10, (q) => {
    assert.ok(Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z) >= r.r + SUB.radius - 0.05);
  });
});

test('무작위 입력 10초 후에도 바닥 위·맵 안', () => {
  const rng = mulberry32(99);
  const starts = [];
  while (starts.length < 20) {
    const x = (rng() - 0.5) * 380, z = (rng() - 0.5) * 380;
    const f = floorAt(sea, x, z);
    if (f + SUB.clearance > SUB.ceiling) continue;
    const y = f + SUB.clearance + rng() * (SUB.ceiling - f - SUB.clearance);
    if (sea.solids.some((s) => Math.hypot(x - s.x, y - s.y, z - s.z) < s.r + SUB.radius)) continue;
    starts.push({ x, y, z, yaw: rng() * 6.28 });
  }
  const zones = new Set(starts.map((p) => zoneAt(sea, p.x, p.z)));
  assert.ok(zones.size >= 2);
  for (const st of starts) {
    const s = createSub(st);
    let input = NONE;
    for (let i = 0; i < 600; i++) {
      if (i % 30 === 0) input = { turn: Math.round(rng() * 2 - 1), move: Math.round(rng() * 2 - 1), lift: Math.round(rng() * 2 - 1) };
      stepSub(s, input, sea, DT);
      assert.ok(s.y >= floorAt(sea, s.x, s.z) + SUB.clearance - 1e-6, 'floor');
      assert.ok(s.y <= SUB.ceiling + 1e-9, 'ceiling');
      assert.ok(Math.abs(s.x) < 200 && Math.abs(s.z) < 200, 'map');
      for (const o of sea.solids) assert.ok(Math.hypot(s.x - o.x, s.y - o.y, s.z - o.z) >= o.r + SUB.radius - 0.05, 'solid');
    }
  }
});
