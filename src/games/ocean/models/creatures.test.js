import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCreature } from './creatures.js';

const collect = (group) => {
  const geos = new Set(), mats = new Set();
  let meshes = 0;
  group.traverse((o) => { if (o.isMesh) { meshes++; geos.add(o.geometry); mats.add(o.material); } });
  return { meshes, geos: geos.size, mats: mats.size };
};

// 리뷰 지적: 상자마다 geometry·material을 새로 만들면 생물 수백 개에서 GPU 상태 전환·메모리가 커짐
test('같은 색 상자는 재질을 공유(열대어 떼: 색 4개 + 흰 줄)', () => {
  const r = collect(buildCreature('fish').group);
  assert.ok(r.mats <= 5, `mats ${r.mats}`);
});

test('같은 크기 상자는 geometry를 공유(개체 두 마리 합쳐도 늘지 않음)', () => {
  const a = collect(buildCreature('crab').group);
  const both = new Set();
  for (const g of [buildCreature('crab').group, buildCreature('crab').group]) g.traverse((o) => o.isMesh && both.add(o.geometry));
  assert.equal(both.size, a.geos);
});
