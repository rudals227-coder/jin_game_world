import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSeabed, floorAt, zoneAt, inSecret, WORLD_SIZE, SURFACE_Y,
} from './seabed.js';
import { PICKUPS } from './collection.js';

const SEEDS = [1, 2, 3];
const seas = new Map(SEEDS.map((s) => [s, generateSeabed(s)]));
const clearOfSolids = (sea, p, pad = 0) => sea.solids.every((s) => Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) >= s.r + pad);

test('같은 시드는 같은 바다', () => {
  const a = generateSeabed(7), b = generateSeabed(7);
  assert.equal(a.items.length, b.items.length);
  for (let i = 0; i < a.heights.length; i += 997) assert.equal(a.heights[i], b.heights[i]);
  assert.deepEqual(a.spawn, b.spawn);
});

for (const seed of SEEDS) {
  const sea = seas.get(seed);

  test(`[${seed}] spawn은 얕은 구역, 바닥보다 3m 이상 위, solids와 겹치지 않음`, () => {
    const { x, y, z } = sea.spawn;
    assert.equal(zoneAt(sea, x, z), 'shallow');
    assert.ok(y - floorAt(sea, x, z) >= 3);
    assert.ok(y < SURFACE_Y - 1);
    assert.ok(clearOfSolids(sea, sea.spawn, 1.5));
  });

  test(`[${seed}] 세 구역이 모두 존재`, () => {
    const n = { shallow: 0, mid: 0, deep: 0 };
    const h = WORLD_SIZE / 2;
    for (let x = -h; x <= h; x += 8) for (let z = -h; z <= h; z += 8) n[zoneAt(sea, x, z)]++;
    for (const k in n) assert.ok(n[k] > 50, `${k}=${n[k]}`);
  });

  test(`[${seed}] 가장자리는 막혀 있음`, () => {
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      assert.ok(floorAt(sea, Math.sin(a) * 199, Math.cos(a) * 199) >= -0.5);
    }
  });

  test(`[${seed}] 비밀 장소는 벽으로 둘러싸임`, () => {
    const s = sea.secret;
    assert.ok(floorAt(sea, s.x, s.z) < -30);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      let wall = false;
      for (let d = 0; d <= s.r + 15; d += 0.5) {
        if (floorAt(sea, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d) >= -0.5) { wall = true; break; }
      }
      assert.ok(wall, `방향 ${i}`);
    }
  });

  test(`[${seed}] 수집품은 지정 구역에 있고 바닥 바로 위`, () => {
    assert.ok(sea.items.length > 60);
    for (const it of sea.items) {
      const zone = inSecret(sea, it.x, it.z) ? 'deep' : zoneAt(sea, it.x, it.z);
      assert.equal(zone, PICKUPS[it.type].zone, `${it.type} at ${it.x},${it.z}`);
      assert.ok(Math.abs(it.y - (floorAt(sea, it.x, it.z) + 0.2)) < 0.01);
      assert.ok(clearOfSolids(sea, it));
      assert.equal(it.taken, false);
      assert.equal(it.stuck, PICKUPS[it.type].stuck);
    }
    const inS = sea.items.filter((it) => inSecret(sea, it.x, it.z));
    assert.ok(inS.some((it) => it.type === 'chest'));
  });

  test(`[${seed}] 소용돌이 4개, secret 진입·탈출 경로가 있다`, () => {
    assert.equal(sea.vortices.length, 4);
    const into = sea.vortices.filter((v) => inSecret(sea, v.dest.x, v.dest.z));
    assert.equal(into.length, 1);
    assert.ok(!inSecret(sea, into[0].x, into[0].z));
    assert.ok(into[0].secret);
    const inside = sea.vortices.filter((v) => inSecret(sea, v.x, v.z));
    assert.ok(inside.length >= 1);
    for (const v of inside) assert.ok(!inSecret(sea, v.dest.x, v.dest.z));
  });

  test(`[${seed}] 소용돌이 도착지는 빈 물`, () => {
    for (const v of sea.vortices) {
      const d = v.dest;
      assert.ok(d.y - floorAt(sea, d.x, d.z) >= 2, 'floor');
      assert.ok(d.y <= SURFACE_Y - 1.5, 'surface');
      assert.ok(clearOfSolids(sea, d, 2), 'solids');
      for (const w of sea.vortices) assert.ok(Math.hypot(d.x - w.x, d.y - w.y, d.z - w.z) >= 8, 'other vortex');
    }
  });
}

// 리뷰 지적: 소용돌이가 스폰 바로 옆이면 시작하자마자 깊은 곳으로 빨려 감(약 1% 지도)
test('소용돌이는 스폰에서 끌림 반경(9m)+여유 밖', () => {
  for (const seed of [1, 2, 3, 42, 188, 202, 207]) {
    const sea = seed <= 3 ? seas.get(seed) : generateSeabed(seed);
    for (const v of sea.vortices) {
      assert.ok(Math.hypot(v.x - sea.spawn.x, v.z - sea.spawn.z) >= 15, `seed ${seed} vortex ${v.uid}`);
    }
  }
});

test('산호 언덕: 얕은 구역에 여러 개, 스폰과 떨어져 있고 꼭대기는 수면 아래', () => {
  for (const seed of SEEDS) {
    const sea = seas.get(seed);
    assert.ok(sea.bommies.length >= 6, `seed ${seed}: ${sea.bommies.length}`);
    for (const b of sea.bommies) {
      assert.equal(zoneAt(sea, b.x, b.z), 'shallow');
      assert.ok(Math.hypot(b.x - sea.spawn.x, b.z - sea.spawn.z) >= 20);
      for (const s of b.spheres) assert.ok(s.y + s.r < SURFACE_Y - 1.5, `top ${s.y + s.r}`);
    }
    assert.ok(sea.corals.length >= 800, `corals ${sea.corals.length}`);
  }
});
