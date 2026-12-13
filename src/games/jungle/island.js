// 정글 섬 생성 — 순수 모델(three.js 모름).
// 좌표: 단위 m, 섬 중심 원점, 지면 x–z, +y 위. 격자 GRID×GRID(2m 간격)에 높이·지형 타입 저장.

export const T = { DEEP: 0, SHALLOW: 1, BEACH: 2, FIELD: 3, FOREST: 4, HILL: 5, POND: 6 };
export const WORLD_SIZE = 400;
export const GRID = 201;
export const SEA_LEVEL = 0;
const TRUNK_R = { palm: 0.3, broad: 0.5 }; // 충돌용 줄기 반경(m)
export const TREE_GAP = 3.0; // 나무 사이 최소 여유(차가 지나갈 틈)

const HALF = WORLD_SIZE / 2;
const CELL = WORLD_SIZE / (GRID - 1);
const HILL_LEVEL = 12;
const OUTSIDE_HEIGHT = -6;
const SPAWN_CLEAR = 8;

// ---------- 시드 RNG / 노이즈 ----------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967296) * 2 - 1; // [-1,1)
}

function valueNoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x, z, seed, octaves = 4) {
  let sum = 0, amp = 1, freq = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x * freq, z * freq, seed + o * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm; // 대략 [-1,1]
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------- 조회 ----------
const idx = (i, j) => j * GRID + i;
const toGrid = (v) => (v + HALF) / CELL;

export function heightAt(island, x, z) {
  const gx = toGrid(x), gz = toGrid(z);
  if (gx < 0 || gz < 0 || gx > GRID - 1 || gz > GRID - 1) return OUTSIDE_HEIGHT;
  const i = Math.min(GRID - 2, Math.floor(gx)), j = Math.min(GRID - 2, Math.floor(gz));
  const fx = gx - i, fz = gz - j;
  const H = island.heights;
  const a = H[idx(i, j)], b = H[idx(i + 1, j)], c = H[idx(i, j + 1)], d = H[idx(i + 1, j + 1)];
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}

export function typeAt(island, x, z) {
  const i = Math.round(toGrid(x)), j = Math.round(toGrid(z));
  if (i < 0 || j < 0 || i > GRID - 1 || j > GRID - 1) return T.DEEP;
  return island.types[idx(i, j)];
}

export function normalAt(island, x, z) {
  const e = CELL;
  const hx = (heightAt(island, x + e, z) - heightAt(island, x - e, z)) / (2 * e);
  const hz = (heightAt(island, x, z + e) - heightAt(island, x, z - e)) / (2 * e);
  const len = Math.hypot(hx, 1, hz);
  return { x: -hx / len, y: 1 / len, z: -hz / len };
}

// ---------- 생성 ----------
export function generateIsland(seed) {
  const rng = mulberry32(seed);
  const heights = new Float32Array(GRID * GRID);
  const types = new Uint8Array(GRID * GRID);
  const nSeed = (seed * 7919) | 0;

  // 해안선 반경 R(θ): 145~175m
  const coastR = (theta) => 160 + 15 * valueNoise(Math.cos(theta) * 2 + 5, Math.sin(theta) * 2 + 5, nSeed + 7);

  // 봉우리 2~4개
  const peaks = [];
  const peakCount = 2 + Math.floor(rng() * 3);
  for (let tries = 0; peaks.length < peakCount && tries < 200; tries++) {
    const ang = rng() * Math.PI * 2;
    const r = 55 + rng() * 60;
    const p = { x: Math.cos(ang) * r, z: Math.sin(ang) * r, h: 18 + rng() * 12, s: 18 + rng() * 10 };
    if (peaks.every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= 70)) peaks.push(p);
  }

  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = -HALF + i * CELL, z = -HALF + j * CELL;
      const r = Math.hypot(x, z);
      const R = coastR(Math.atan2(z, x));
      const land = smoothstep(R + 8, R - 25, r);
      const rolling = 4 + 2 * fbm(x / 60, z / 60, nSeed);
      let h = -8 + (8 + rolling) * land;
      for (const p of peaks) {
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        h += p.h * Math.exp(-d2 / (2 * p.s * p.s)) * land;
      }
      heights[idx(i, j)] = h;
    }
  }

  // 연못 1~2개: 내륙 평지, 봉우리와 떨어진 곳
  const ponds = [];
  const pondCount = 1 + Math.floor(rng() * 2);
  for (let tries = 0; ponds.length < pondCount && tries < 400; tries++) {
    const ang = rng() * Math.PI * 2;
    const r = 25 + rng() * 85;
    const p = { x: Math.cos(ang) * r, z: Math.sin(ang) * r, r: 10 + rng() * 6 };
    if (r > coastR(ang) - 45) continue;
    if (peaks.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.s * 2 + p.r)) continue;
    if (ponds.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r + 30)) continue;
    ponds.push(p);
  }
  for (const p of ponds) {
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const x = -HALF + i * CELL, z = -HALF + j * CELL;
        const d = Math.hypot(x - p.x, z - p.z);
        if (d > p.r * 1.6) continue;
        const k = smoothstep(p.r * 1.6, p.r * 0.6, d);
        heights[idx(i, j)] = heights[idx(i, j)] * (1 - k) + -0.6 * k; // 연못 바닥 -0.6m(차가 잠기지 않게 얕게)
      }
    }
  }

  // 지형 타입: 물/해변/언덕, 나머지는 습도 노이즈 중앙값으로 들판/숲 반반
  const moist = new Float32Array(GRID * GRID);
  const landVals = [];
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const k = idx(i, j);
      const x = -HALF + i * CELL, z = -HALF + j * CELL;
      const h = heights[k];
      const inPond = ponds.some((p) => Math.hypot(x - p.x, z - p.z) <= p.r);
      if (inPond) types[k] = T.POND;
      else if (h < -1.2) types[k] = T.DEEP;
      else if (h < SEA_LEVEL) types[k] = T.SHALLOW;
      else if (h < 1.0) types[k] = T.BEACH;
      else if (h >= HILL_LEVEL) types[k] = T.HILL;
      else {
        types[k] = 255; // 미정 → 들판/숲
        moist[k] = fbm(x / 45 + 100, z / 45 - 50, nSeed + 31);
        landVals.push(moist[k]);
      }
    }
  }
  landVals.sort((a, b) => a - b);
  const median = landVals[Math.floor(landVals.length / 2)] ?? 0;
  for (let k = 0; k < types.length; k++) {
    if (types[k] === 255) types[k] = moist[k] > median ? T.FOREST : T.FIELD;
  }

  const island = { seed, heights, types, ponds, peaks: peaks.map(({ x, z, h }) => ({ x, z, h })), spawn: null, trees: [], rocks: [] };

  island.spawn = chooseSpawn(island);
  scatterObstacles(island, rng);
  return island;
}

function chooseSpawn(island) {
  const { ponds } = island;
  let best = null;
  const ok = (x, z, needField) => {
    const t = typeAt(island, x, z);
    if (needField ? t !== T.FIELD : !(t === T.FIELD || t === T.FOREST)) return false;
    if (normalAt(island, x, z).y <= 0.97) return false;
    return ponds.every((p) => Math.hypot(x - p.x, z - p.z) > p.r * 1.6 + 6);
  };
  for (const needField of [true, false]) {
    for (let r = 0; r <= 120 && !best; r += 4) {
      const steps = Math.max(1, Math.round((2 * Math.PI * r) / 4));
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (ok(x, z, needField)) { best = { x, z }; break; }
      }
    }
    if (best) {
      if (!needField) paintField(island, best.x, best.z, 14); // 숲 한가운데면 들판으로 개간
      break;
    }
  }
  if (!best) { best = { x: 0, z: 0 }; paintField(island, 0, 0, 14); }
  return { x: best.x, z: best.z, yaw: Math.atan2(-best.x, -best.z) }; // 섬 중심 쪽을 바라봄
}

function paintField(island, cx, cz, rad) {
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = -HALF + i * CELL, z = -HALF + j * CELL;
      const k = idx(i, j);
      if (Math.hypot(x - cx, z - cz) <= rad && island.types[k] === T.FOREST) island.types[k] = T.FIELD;
    }
  }
}

// 나무·바위 배치: 다트 던지기 + 공간 해시로 최소 간격 보장
function scatterObstacles(island, rng) {
  const { spawn, ponds } = island;
  const placed = [];
  const BUCKET = 8;
  const buckets = new Map();
  const key = (bx, bz) => bx * 100003 + bz;
  const fits = (x, z, r) => {
    const bx = Math.floor(x / BUCKET), bz = Math.floor(z / BUCKET);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const list = buckets.get(key(bx + dx, bz + dz));
        if (!list) continue;
        for (const o of list) if (Math.hypot(o.x - x, o.z - z) < o.r + r + TREE_GAP) return false;
      }
    }
    return true;
  };
  const add = (o) => {
    placed.push(o);
    const k = key(Math.floor(o.x / BUCKET), Math.floor(o.z / BUCKET));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(o);
  };
  const clearOf = (x, z) =>
    Math.hypot(x - spawn.x, z - spawn.z) >= SPAWN_CLEAR + 2 &&
    ponds.every((p) => Math.hypot(x - p.x, z - p.z) >= p.r + 4);

  for (let n = 0; n < 9000; n++) {
    const x = (rng() * 2 - 1) * HALF * 0.92, z = (rng() * 2 - 1) * HALF * 0.92;
    const t = typeAt(island, x, z);
    let kind = null;
    if (t === T.FOREST) { const q = rng(); kind = q < 0.35 ? 'palm' : q < 0.7 ? 'broad' : 'bush'; }
    else if (t === T.FIELD) { if (rng() < 0.06) kind = rng() < 0.5 ? 'bush' : 'palm'; }
    else if (t === T.HILL) { if (heightAt(island, x, z) < 17 && rng() < 0.12) kind = 'broad'; } // 높은 언덕 꼭대기는 전망을 위해 비움
    if (!kind) continue;
    const r = kind === 'palm' ? 0.8 : kind === 'broad' ? 1.5 : 1.0;
    if (!clearOf(x, z) || normalAt(island, x, z).y < 0.8 || !fits(x, z, r)) continue;
    const o = { x, z, r, kind };
    add(o);
    island.trees.push(o);
  }
  for (let n = 0, made = 0; n < 2000 && made < 45; n++) {
    const x = (rng() * 2 - 1) * HALF * 0.9, z = (rng() * 2 - 1) * HALF * 0.9;
    const t = typeAt(island, x, z);
    if (!(t === T.FIELD || t === T.HILL || t === T.BEACH)) continue;
    const r = 0.8 + rng() * 1.0;
    if (!clearOf(x, z) || !fits(x, z, r)) continue;
    const o = { x, z, r };
    add(o);
    island.rocks.push(o);
    made++;
  }
  // 충돌체: 나무는 줄기만(덤불은 통과), 바위는 그대로
  island.solids = [
    ...island.trees.filter((t) => t.kind !== 'bush').map((t) => ({ x: t.x, z: t.z, r: TRUNK_R[t.kind], trunk: true })),
    ...island.rocks.map((r) => ({ x: r.x, z: r.z, r: r.r })),
  ];
}
