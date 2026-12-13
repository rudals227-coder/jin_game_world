import test from 'node:test';
import assert from 'node:assert/strict';
import {
  T, WORLD_SIZE, GRID, SEA_LEVEL, TREE_GAP,
  mulberry32, generateIsland, heightAt, typeAt, normalAt,
} from './island.js';

const CELL = WORLD_SIZE / (GRID - 1);
const HALF = WORLD_SIZE / 2;

test('mulberry32 is deterministic and in [0,1)', () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 100; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
});

test('deterministic per seed', () => {
  const a = generateIsland(7), b = generateIsland(7), c = generateIsland(8);
  assert.deepEqual(a.heights, b.heights);
  assert.deepEqual(a.trees, b.trees);
  assert.notDeepEqual(a.heights, c.heights);
});

test('heightAt interpolates between grid points', () => {
  const isl = generateIsland(3);
  const x0 = -HALF + 100 * CELL, z0 = -HALF + 100 * CELL;
  const h0 = heightAt(isl, x0, z0), h1 = heightAt(isl, x0 + CELL, z0);
  const hm = heightAt(isl, x0 + CELL / 2, z0);
  assert.ok(hm >= Math.min(h0, h1) - 1e-6 && hm <= Math.max(h0, h1) + 1e-6);
  assert.equal(heightAt(isl, 9999, 0), -6);
  assert.equal(typeAt(isl, 9999, 0), T.DEEP);
});

test('200 seeds are well-formed', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const isl = generateIsland(seed);
    const msg = `seed ${seed}`;
    // 경계는 깊은 바다
    for (let i = 0; i < GRID; i += 4) {
      for (const [x, z] of [
        [-HALF + i * CELL, -HALF], [-HALF + i * CELL, HALF - 2 * CELL],
        [-HALF, -HALF + i * CELL], [HALF - 2 * CELL, -HALF + i * CELL],
      ]) {
        assert.ok(heightAt(isl, x, z) < SEA_LEVEL, msg + ' border height');
        assert.equal(typeAt(isl, x, z), T.DEEP, msg + ' border type');
      }
    }
    // 시작점: 평평한 들판
    const { spawn } = isl;
    assert.equal(typeAt(isl, spawn.x, spawn.z), T.FIELD, msg + ' spawn type');
    assert.ok(normalAt(isl, spawn.x, spawn.z).y > 0.95, msg + ' spawn flat');
    // 봉우리
    assert.ok(isl.peaks.length >= 1, msg + ' peaks');
    assert.ok(Math.max(...isl.peaks.map((p) => p.h)) >= 18, msg + ' peak height');
    // 연못
    assert.ok(isl.ponds.length >= 1, msg + ' ponds');
    for (const p of isl.ponds) assert.equal(typeAt(isl, p.x, p.z), T.POND, msg + ' pond center');
    // 들판·숲 비율
    let land = 0, field = 0, forest = 0;
    for (const t of isl.types) {
      if (t === T.BEACH || t === T.FIELD || t === T.FOREST || t === T.HILL) land++;
      if (t === T.FIELD) field++;
      if (t === T.FOREST) forest++;
    }
    assert.ok(field / land >= 0.15, `${msg} field ratio ${(field / land).toFixed(2)}`);
    assert.ok(forest / land >= 0.15, `${msg} forest ratio ${(forest / land).toFixed(2)}`);
    // 나무 간격·위치
    const tr = isl.trees;
    for (let i = 0; i < tr.length; i++) {
      const t = typeAt(isl, tr[i].x, tr[i].z);
      assert.ok(t === T.FIELD || t === T.FOREST || t === T.HILL, msg + ' tree on land');
      for (let j = i + 1; j < tr.length; j++) {
        const d = Math.hypot(tr[i].x - tr[j].x, tr[i].z - tr[j].z);
        assert.ok(d >= tr[i].r + tr[j].r + TREE_GAP - 1e-9, msg + ' tree gap');
      }
    }
    for (const o of [...tr, ...isl.rocks]) {
      assert.ok(Math.hypot(o.x - spawn.x, o.z - spawn.z) >= 8, msg + ' spawn clear');
    }
  }
});
