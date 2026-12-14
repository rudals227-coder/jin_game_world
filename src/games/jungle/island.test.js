import test from 'node:test';
import assert from 'node:assert/strict';
import {
  T, WORLD_SIZE, GRID, SEA_LEVEL, TREE_GAP, VALLEY_GAP,
  CLIMB_LIMIT, mulberry32, generateIsland, heightAt, typeAt, normalAt, valleyFactor, caveFactor,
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
    const tr = [...isl.trees].sort((a, b) => a.x - b.x); // x로 정렬해 가까운 쌍만 비교
    for (let i = 0; i < tr.length; i++) {
      const t = typeAt(isl, tr[i].x, tr[i].z);
      assert.ok(t === T.FIELD || t === T.FOREST || t === T.HILL, msg + ' tree on land');
      for (let j = i + 1; j < tr.length && tr[j].x - tr[i].x < 10; j++) {
        const d = Math.hypot(tr[i].x - tr[j].x, tr[i].z - tr[j].z);
        const v = isl.valley;
        const inV = (t) => Math.hypot(t.x - v.x, t.z - v.z) < v.r - 1;
        const gap = inV(tr[i]) && inV(tr[j]) ? VALLEY_GAP : TREE_GAP;
        assert.ok(d >= tr[i].r + tr[j].r + gap - 1e-9, msg + ' tree gap');
      }
    }
    for (const o of [...tr, ...isl.rocks]) {
      assert.ok(Math.hypot(o.x - spawn.x, o.z - spawn.z) >= 8, msg + ' spawn clear');
    }
  }
});

// 개정 1: 나무는 줄기만 막고 덤불은 지나간다. 줄기 사이 틈은 차가 지나갈 만큼 넓은 곳이 많아야 한다.
test('solids are tree trunks and rocks only (bushes passable)', () => {
  for (const seed of [3, 77, 2026, 0x9e3779b9]) {
    const isl = generateIsland(seed);
    const trees = isl.trees.filter((t) => t.kind !== 'bush');
    assert.equal(isl.solids.length, trees.length + isl.rocks.length + isl.logs.length * 3 + isl.arches.length * 2);
    for (const s of isl.solids) assert.ok(s.r > 0 && s.r <= 2, `solid r ${s.r}`);
    const trunkR = isl.solids.filter((s) => s.trunk).map((s) => s.r);
    assert.ok(trunkR.length === trees.length && trunkR.every((r) => r <= 1.2), 'trunk radius small');
    assert.ok(isl.trees.some((t) => t.kind === 'bush'), 'has bushes');
  }
});

// ---------- 개정 2: 큰 섬 · 숨은 골짜기 · 동굴 · 강 · 폭포 · 다양한 나무/바위 ----------
const idx = (i, j) => j * GRID + i;
const cellXZ = (i, j) => [-HALF + i * CELL, -HALF + j * CELL];
const LAND = new Set([T.BEACH, T.FIELD, T.FOREST, T.HILL]);
const distSeg = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
// 격자 BFS: 인접 칸 높이차/CELL <= limit, 깊은 물 제외, blocked(i,j)면 못 감
function reach(isl, limit, blocked = () => false) {
  const seen = new Uint8Array(GRID * GRID);
  const si = Math.round((isl.spawn.x + HALF) / CELL), sj = Math.round((isl.spawn.z + HALF) / CELL);
  const q = [idx(si, sj)];
  seen[q[0]] = 1;
  while (q.length) {
    const k = q.pop();
    const i = k % GRID, j = (k - i) / GRID;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= GRID || b >= GRID) continue;
      const n = idx(a, b);
      if (seen[n] || isl.types[n] === T.DEEP || blocked(a, b)) continue;
      if (Math.abs(isl.heights[n] - isl.heights[k]) / CELL > limit) continue;
      seen[n] = 1;
      q.push(n);
    }
  }
  return seen;
}
const SEEDS = Array.from({ length: 24 }, (_, i) => i * 7919 + 13);
const inRidgeBand = (isl, x, z) => {
  const d = Math.hypot(x - isl.valley.x, z - isl.valley.z);
  return d > isl.valley.r - 1 && d < isl.valley.r + 23;
};

test('island is about 1.5x larger (coast ~230-260 m from centre)', () => {
  for (const seed of SEEDS) {
    const isl = generateIsland(seed);
    let sum = 0;
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      let r = 0;
      while (r < HALF && typeAt(isl, Math.cos(a) * r, Math.sin(a) * r) !== T.DEEP) r += 2;
      // 강 하구(깊은 물)에서 멈췄을 수 있으니 더 밖에 육지가 있으면 계속
      for (let r2 = r; r2 < HALF; r2 += 2) if (LAND.has(typeAt(isl, Math.cos(a) * r2, Math.sin(a) * r2))) r = r2;
      sum += r;
    }
    const avg = sum / 32;
    assert.ok(avg >= 215 && avg <= 275, `seed ${seed} avg coast ${avg.toFixed(0)}`);
  }
});

test('hidden valley: ringed by cliffs, reachable only through the cave', () => {
  for (const seed of SEEDS) {
    const isl = generateIsland(seed);
    const msg = `seed ${seed}`;
    const { valley: v, cave: c } = isl;
    assert.ok(v && c, msg + ' has valley & cave');
    assert.ok(v.r >= 35, msg + ' valley size');
    assert.equal(typeAt(isl, v.x, v.z), T.FOREST, msg + ' valley floor is jungle');
    const vi = Math.round((v.x + HALF) / CELL), vj = Math.round((v.z + HALF) / CELL);
    // 동굴을 막으면 (차가 오를 수 있는 한계로도) 못 들어감
    const blocked = (i, j) => { const [x, z] = cellXZ(i, j); return distSeg(x, z, c.ax, c.az, c.bx, c.bz) < c.w + 4; };
    assert.equal(reach(isl, CLIMB_LIMIT, blocked)[idx(vi, vj)], 0, msg + ' valley sealed without cave');
    // 동굴로는 여유 있게 들어감
    assert.equal(reach(isl, CLIMB_LIMIT * 0.6)[idx(vi, vj)], 1, msg + ' valley reachable via cave');
    // 분위기 판정
    assert.ok(valleyFactor(isl, v.x, v.z) > 0.99 && valleyFactor(isl, isl.spawn.x, isl.spawn.z) === 0, msg + ' valleyFactor');
    assert.ok(caveFactor(isl, (c.ax + c.bx) / 2, (c.az + c.bz) / 2) > 0.9, msg + ' caveFactor inside');
    assert.equal(caveFactor(isl, isl.spawn.x, isl.spawn.z), 0, msg + ' caveFactor outside');
    assert.ok(Math.hypot(isl.spawn.x - v.x, isl.spawn.z - v.z) > v.r + 30, msg + ' spawn outside valley');
  }
});

test('nearly all land is reachable, and no trap slopes outside the ridge', () => {
  for (const seed of SEEDS) {
    const isl = generateIsland(seed);
    const seen = reach(isl, CLIMB_LIMIT * 0.8);
    let land = 0, got = 0, steep = 0;
    for (let j = 1; j < GRID - 1; j++) {
      for (let i = 1; i < GRID - 1; i++) {
        const k = idx(i, j), t = isl.types[k];
        const [x, z] = cellXZ(i, j);
        if (t === T.DEEP || inRidgeBand(isl, x, z)) continue;
        if (LAND.has(t)) { land++; if (seen[k]) got++; }
        const n = normalAt(isl, x, z);
        if (Math.hypot(n.x, n.z) / n.y > CLIMB_LIMIT * 0.9) steep++;
      }
    }
    assert.ok(got / land >= 0.97, `seed ${seed} reachable ${(got / land).toFixed(3)}`);
    assert.equal(steep, 0, `seed ${seed}: ${steep} too-steep cells outside the ridge`);
  }
});

test('river flows from the outer waterfall to the sea, with shallow fords', () => {
  for (const seed of SEEDS) {
    const isl = generateIsland(seed);
    const msg = `seed ${seed}`;
    const { pts, fords } = isl.river;
    assert.ok(pts.length >= 12, msg + ' river length ' + pts.length);
    for (let i = 1; i < pts.length; i++) assert.ok(pts[i].s <= pts[i - 1].s + 1e-9, msg + ' surface flows downhill');
    const last = pts[pts.length - 1];
    assert.ok(last.s <= 0.05 && heightAt(isl, last.x, last.z) < -0.5, msg + ' reaches the sea');
    const deep = pts.filter((p) => typeAt(isl, p.x, p.z) === T.DEEP).length;
    assert.ok(deep >= pts.length * 0.4, msg + ' river is a real barrier');
    assert.ok(fords.length >= 2, msg + ' fords');
    for (const fi of fords) {
      const p = pts[fi];
      for (const e of [-3, -1.5, 0, 1.5, 3]) {
        // 강을 가로지르는 선 위는 모두 얕음
        const x = p.x + p.nx * e, z = p.z + p.nz * e;
        assert.notEqual(typeAt(isl, x, z), T.DEEP, msg + ' ford not deep');
        assert.ok(p.s - heightAt(isl, x, z) <= 0.5, msg + ' ford depth');
      }
    }
    const fall = isl.waterfalls.find((w) => w.kind === 'outer');
    assert.ok(Math.hypot(fall.x1 - pts[0].x, fall.z1 - pts[0].z) < 12, msg + ' river starts under the waterfall');
  }
});

test('two waterfalls, each a real drop', () => {
  for (const seed of SEEDS) {
    const isl = generateIsland(seed);
    assert.deepEqual(isl.waterfalls.map((w) => w.kind).sort(), ['inner', 'outer']);
    for (const w of isl.waterfalls) {
      assert.ok(w.top - w.bottom >= 10, `seed ${seed} ${w.kind} drop ${(w.top - w.bottom).toFixed(1)}`);
      assert.ok(Math.abs(heightAt(isl, w.x0, w.z0) - w.top) < 3, `seed ${seed} ${w.kind} lip on the cliff`);
    }
    const pool = isl.pools[0];
    assert.equal(typeAt(isl, pool.x, pool.z), T.POND, 'valley pool');
    assert.ok(Math.hypot(pool.x - isl.valley.x, pool.z - isl.valley.z) < isl.valley.r, 'pool inside valley');
  }
});

test('more kinds of trees and rocks; denser jungle in the valley', () => {
  const kinds = new Set(), rockKinds = new Set();
  let logs = 0, arches = 0;
  for (const seed of SEEDS.slice(0, 6)) {
    const isl = generateIsland(seed);
    isl.trees.forEach((t) => kinds.add(t.kind));
    isl.rocks.forEach((r) => rockKinds.add(r.kind));
    logs += isl.logs.length;
    arches += isl.arches.length;
    const v = isl.valley;
    const inV = isl.trees.filter((t) => Math.hypot(t.x - v.x, t.z - v.z) < v.r - 3).length / (Math.PI * (v.r - 3) ** 2);
    let forestCells = 0;
    for (let k = 0; k < isl.types.length; k++) if (isl.types[k] === T.FOREST) forestCells++;
    const outside = isl.trees.filter((t) => typeAt(isl, t.x, t.z) === T.FOREST && Math.hypot(t.x - v.x, t.z - v.z) > v.r + 25).length / (forestCells * CELL * CELL);
    assert.ok(inV > outside * 1.4, `valley density ${inV.toFixed(4)} vs ${outside.toFixed(4)}`);
    // 아치는 차가 지나갈 만큼 넓음
    for (const a of isl.arches) assert.ok(a.span - 2 * a.pr >= 4, 'arch gap');
    // 동굴 통로엔 아무것도 없음
    for (const o of isl.solids) assert.ok(distSeg(o.x, o.z, isl.cave.ax, isl.cave.az, isl.cave.bx, isl.cave.bz) > isl.cave.w + o.r, 'cave clear');
  }
  for (const k of ['palm', 'broad', 'bush', 'giant', 'banana', 'bamboo', 'flower']) assert.ok(kinds.has(k), 'tree kind ' + k);
  for (const k of ['rock', 'mossy', 'pile']) assert.ok(rockKinds.has(k), 'rock kind ' + k);
  assert.ok(logs >= 12 && arches >= 6, `logs ${logs} arches ${arches}`);
});
