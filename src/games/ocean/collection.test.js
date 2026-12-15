import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KINDS, PICKUPS, emptyCollection, loadCollection, saveCollection, addFinds, totalCount, foundKinds,
} from './collection.js';

const fakeStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

test('KINDS는 14종이고 id가 겹치지 않는다', () => {
  assert.equal(KINDS.length, 14);
  assert.equal(new Set(KINDS.map((k) => k.id)).size, 14);
  for (const k of KINDS) assert.ok(['shallow', 'mid', 'deep'].includes(k.zone));
});

test('PICKUPS의 yields는 모두 KINDS id다', () => {
  const ids = new Set(KINDS.map((k) => k.id));
  for (const [id, p] of Object.entries(PICKUPS)) {
    assert.ok(p.yields.length > 0, id);
    for (const y of p.yields) assert.ok(ids.has(y), `${id} → ${y}`);
  }
  assert.equal(PICKUPS.chest.stuck, 3);
  assert.equal(PICKUPS.crystal.stuck, 2);
  assert.deepEqual(PICKUPS.chest.yields, ['coin', 'coin', 'coin', 'gem', 'gem']);
});

test('addFinds: 처음 찾은 종류만 newKinds에 들어간다', () => {
  const start = emptyCollection();
  const r1 = addFinds(start, ['coin', 'coin', 'gem']);
  assert.equal(r1.col.coin, 2);
  assert.equal(r1.col.gem, 1);
  assert.deepEqual(r1.newKinds, ['coin', 'gem']);
  assert.equal(start.coin, 0);
  const r2 = addFinds(r1.col, ['coin']);
  assert.deepEqual(r2.newKinds, []);
  assert.equal(r1.col.coin, 2);
  assert.equal(r2.col.coin, 3);
});

test('load/save 왕복', () => {
  const s = fakeStorage();
  const col = addFinds(emptyCollection(), ['shell', 'pearl', 'pearl']).col;
  saveCollection(col, s);
  assert.deepEqual(loadCollection(s), col);
});

test('깨진 값이면 빈 도감', () => {
  for (const raw of ['{oops', '[1,2]', '{"coin":-3,"zzz":5,"gem":"x"}', 'null']) {
    assert.deepEqual(loadCollection(fakeStorage({ 'jgw.ocean.collection': raw })), emptyCollection(), raw);
  }
  assert.deepEqual(loadCollection(fakeStorage()), emptyCollection());
});

test('storage 접근이 예외여도 load는 빈 도감, save는 조용히 무시', () => {
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(loadCollection(bad), emptyCollection());
  assert.doesNotThrow(() => saveCollection(emptyCollection(), bad));
});

test('totalCount/foundKinds', () => {
  const col = { ...emptyCollection(), coin: 2, gem: 1 };
  assert.equal(totalCount(col), 3);
  assert.equal(foundKinds(col), 2);
});
