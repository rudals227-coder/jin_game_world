// 정글 섬 생성 — 순수 모델(three.js 모름).
// 좌표: 단위 m, 섬 중심 원점, 지면 x–z, +y 위. 격자 GRID×GRID(2m 간격)에 높이·지형 타입 저장.

export const T = { DEEP: 0, SHALLOW: 1, BEACH: 2, FIELD: 3, FOREST: 4, HILL: 5, POND: 6 };
export const WORLD_SIZE = 600;
export const GRID = 301;
export const SEA_LEVEL = 0;
// 충돌용 줄기 반경(m)과 배치 간격용 차지 반경(수관·뿌리). 덤불은 통과(줄기 없음).
const TRUNK_R = { palm: 0.3, broad: 0.5, giant: 1.1, banana: 0.25, bamboo: 0.8, flower: 0.4 };
const FOOT_R = { palm: 0.8, broad: 1.5, bush: 1.0, giant: 3.0, banana: 1.0, bamboo: 1.6, flower: 1.3 };
export const TREE_GAP = 3.0; // 나무 사이 최소 여유(차가 지나갈 틈)
export const VALLEY_GAP = 2.0; // 숨은 골짜기는 더 빽빽(차지 반경 덕에 줄기 사이는 여전히 3m 이상)
export const CLIMB_LIMIT = 1.35; // 차가 오를 수 있는 최대 경사(높이/수평). 이보다 가파르면 절벽
export const VALLEY_R = 40; // 숨은 골짜기 바닥 반경(m)
const RIDGE_W = 19; // 골짜기 둘레 능선 폭(안벽 6 + 마루 6 + 바깥벽 7)
const CAVE_W = 4.5; // 동굴 통로 평평한 반폭

const HALF = WORLD_SIZE / 2;
const CELL = WORLD_SIZE / (GRID - 1);
const HILL_LEVEL = 12;
const OUTSIDE_HEIGHT = -6;
const RIVER_BANK = 10;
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

// 숨은 골짜기 안 정도(0..1): 바닥 1, 능선 밖 0
export function valleyFactor(island, x, z) {
  const v = island.valley;
  return 1 - smoothstep(v.r - 6, v.r + 2, Math.hypot(x - v.x, z - v.z));
}

// 동굴(터널) 안 정도(0..1)
export function caveFactor(island, x, z) {
  const c = island.cave, v = island.valley;
  const px = x - v.x, pz = z - v.z;
  const along = px * c.ux + pz * c.uz;
  const e = Math.abs(px * c.uz - pz * c.ux);
  return (1 - smoothstep(c.w, c.w + 2, e)) * smoothstep(v.r - 1, v.r + 3, along) * (1 - smoothstep(v.r + 16, v.r + 20, along));
}

// ---------- 생성 ----------
export function generateIsland(seed) {
  const rng = mulberry32(seed);
  const heights = new Float32Array(GRID * GRID);
  const types = new Uint8Array(GRID * GRID);
  const nSeed = (seed * 7919) | 0;
  const tmp = { heights }; // 생성 도중 heightAt 조회용
  const hAt = (x, z) => heightAt(tmp, x, z);
  const cellX = (i) => -HALF + i * CELL;

  // 해안선 반경 R(θ): 230~260m
  const coastR = (theta) => 245 + 15 * valueNoise(Math.cos(theta) * 2 + 5, Math.sin(theta) * 2 + 5, nSeed + 7);

  // 숨은 골짜기: 섬 바깥쪽 고리(중심 125~145m), 동굴은 섬 중심을 향함
  const va = rng() * Math.PI * 2, vr = 125 + rng() * 20;
  const valley = { x: Math.cos(va) * vr, z: Math.sin(va) * vr, r: VALLEY_R, floor: 6 + rng() * 2 };
  const ux = -Math.cos(va), uz = -Math.sin(va); // 골짜기 → 섬 중심
  const caveA = { x: valley.x + ux * (VALLEY_R - 6), z: valley.z + uz * (VALLEY_R - 6) };
  const caveB = { x: valley.x + ux * (VALLEY_R + 26), z: valley.z + uz * (VALLEY_R + 26) };
  const dV = (x, z) => Math.hypot(x - valley.x, z - valley.z);

  // 봉우리 3~5개(골짜기·동굴 입구와 떨어지게)
  const peaks = [];
  const peakCount = 3 + Math.floor(rng() * 3);
  for (let tries = 0; peaks.length < peakCount && tries < 600; tries++) {
    const ang = rng() * Math.PI * 2;
    const r = 60 + rng() * 75;
    const p = { x: Math.cos(ang) * r, z: Math.sin(ang) * r, h: 20 + rng() * 14, s: 26 + rng() * 10 };
    if (dV(p.x, p.z) < VALLEY_R + RIDGE_W + 2 * p.s) continue;
    if (Math.hypot(p.x - caveB.x, p.z - caveB.z) < p.s * 1.6) continue;
    if (peaks.every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= 85)) peaks.push(p);
  }

  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = cellX(i), z = cellX(j);
      const r = Math.hypot(x, z);
      const R = coastR(Math.atan2(z, x));
      const land = smoothstep(R + 8, R - 40, r);
      const rolling = 4 + 2 * fbm(x / 60, z / 60, nSeed);
      let h = -8 + (8 + rolling) * land;
      for (const p of peaks) {
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        h += p.h * Math.exp(-d2 / (2 * p.s * p.s)) * land;
      }
      heights[idx(i, j)] = h;
    }
  }

  // 강: 골짜기 능선 바깥 폭포 웅덩이에서 시작해 내리막을 따라 바다로(연못 파기 전 지형으로 경로를 정함)
  const river = planRiver(rng, hAt, valley, va, caveA, caveB);
  // 연못 2~3개: 내륙 평지, 봉우리·골짜기·동굴 입구와 떨어진 곳
  const ponds = [];
  const pondCount = 2 + (rng() < 0.5 ? 1 : 0);
  for (let tries = 0; ponds.length < pondCount && tries < 600; tries++) {
    const ang = rng() * Math.PI * 2;
    const r = 35 + rng() * 135;
    const p = { x: Math.cos(ang) * r, z: Math.sin(ang) * r, r: 10 + rng() * 6, level: 0 };
    if (r > coastR(ang) - 55) continue;
    if (peaks.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.s * 2 + p.r)) continue;
    if (dV(p.x, p.z) < VALLEY_R + RIDGE_W + 10 + p.r * 2) continue;
    if (Math.hypot(p.x - caveB.x, p.z - caveB.z) < p.r * 2 + 15) continue;
    if (ponds.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r + 40)) continue;
    if (river.pts.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < p.r * 2 + 22)) continue;
    // 주변이 낮고 고른 곳만(둑이 오를 수 없을 만큼 가팔라지지 않게)
    let rim = -Infinity;
    for (let a = 0; a < 16; a++) rim = Math.max(rim, hAt(p.x + Math.cos(a * 0.3927) * p.r * 1.6, p.z + Math.sin(a * 0.3927) * p.r * 1.6));
    if (rim > 6.5) continue;
    ponds.push(p);
  }
  for (const p of ponds) carveBasin(heights, p, 2.0);

  const riverS = carveRiver(heights, river);

  // 골짜기: 바닥은 평평한 숲, 둘레는 오를 수 없는 절벽 능선
  const floorH = (x, z) => valley.floor + 0.8 * fbm(x / 22, z / 22, nSeed + 77);
  const topH = (x, z) => {
    const th = Math.atan2(z - valley.z, x - valley.x);
    return valley.floor + 24 + 4 * valueNoise(Math.cos(th) * 2 + 11, Math.sin(th) * 2 + 11, nSeed + 51);
  };
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = cellX(i), z = cellX(j);
      const d = dV(x, z);
      if (d >= VALLEY_R + RIDGE_W) continue;
      const k = idx(i, j);
      const R = VALLEY_R, f = floorH(x, z), top = topH(x, z);
      let h;
      if (d <= R) h = f;
      else if (d <= R + 6) h = f + (top - f) * smoothstep(R, R + 6, d);
      else if (d <= R + 12) h = top + 1.2 * fbm(x / 9, z / 9, nSeed + 91);
      else h = top + (heights[k] - top) * smoothstep(R + 12, R + RIDGE_W, d);
      heights[k] = h;
      riverS[k] = NaN; // 능선이 강 웅덩이 가장자리를 덮음
    }
  }

  // 동굴: 능선을 뚫는 통로(차는 평평한 바닥으로 지나감, 지붕은 뷰가 덮음)
  const slices = [];
  for (let a = VALLEY_R - 1; a <= VALLEY_R + 20; a += 1) {
    const x = valley.x + ux * a, z = valley.z + uz * a;
    slices.push({ x, z, top: hAt(x, z) });
  }
  const hA = floorH(caveA.x, caveA.z), hB = hAt(caveB.x, caveB.z);
  const L = Math.hypot(caveB.x - caveA.x, caveB.z - caveA.z);
  const corridorH = (t) => hA + (hB - hA) * smoothstep(0, 1, t);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = cellX(i), z = cellX(j);
      const px = x - caveA.x, pz = z - caveA.z;
      const tRaw = (px * ux + pz * uz) / L;
      if (tRaw < -0.12 || tRaw > 1.12) continue;
      const e = Math.abs(px * uz - pz * ux);
      if (e >= CAVE_W + 3.5) continue;
      const k = idx(i, j);
      const hc = corridorH(Math.max(0, Math.min(1, tRaw)));
      heights[k] = e <= CAVE_W ? hc : hc + (heights[k] - hc) * smoothstep(CAVE_W, CAVE_W + 3.5, e);
      riverS[k] = NaN;
    }
  }
  for (const sl of slices) {
    const along = (sl.x - caveA.x) * ux + (sl.z - caveA.z) * uz;
    sl.floor = corridorH(Math.max(0, Math.min(1, along / L)));
    sl.top = Math.max(sl.top + 0.3, sl.floor + 7.5);
  }
  const cave = { ax: caveA.x, az: caveA.z, bx: caveB.x, bz: caveB.z, ux, uz, w: CAVE_W, slices };

  // 골짜기 안 웅덩이(안쪽 폭포가 떨어지는 곳) — 동굴 맞은편 벽 아래
  const qx = valley.x - ux * (VALLEY_R - 6), qz = valley.z - uz * (VALLEY_R - 6);
  const pool = { x: qx, z: qz, r: 6, level: floorH(qx, qz) };
  carveBasin(heights, pool, 1.4);

  // 폭포 2개: 능선 마루 → 아래 물
  const lipIn = { x: valley.x - ux * (VALLEY_R + 6.5), z: valley.z - uz * (VALLEY_R + 6.5) };
  const nw = river.dir;
  const lipOut = { x: valley.x + nw.x * (VALLEY_R + 11.5), z: valley.z + nw.z * (VALLEY_R + 11.5) };
  const waterfalls = [
    { kind: 'inner', x0: lipIn.x, z0: lipIn.z, x1: valley.x - ux * (VALLEY_R - 1.5), z1: valley.z - uz * (VALLEY_R - 1.5), top: hAt(lipIn.x, lipIn.z), bottom: pool.level + 0.05, w: 5 },
    { kind: 'outer', x0: lipOut.x, z0: lipOut.z, x1: valley.x + nw.x * (VALLEY_R + 19.5), z1: valley.z + nw.z * (VALLEY_R + 19.5), top: hAt(lipOut.x, lipOut.z), bottom: river.pts[0].s + 0.03, w: 6 },
  ];

  // 지형 타입
  const moist = new Float32Array(GRID * GRID);
  const landVals = [];
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const k = idx(i, j);
      const x = cellX(i), z = cellX(j);
      const h = heights[k];
      const inPond = ponds.some((p) => Math.hypot(x - p.x, z - p.z) <= p.r) || Math.hypot(x - pool.x, z - pool.z) <= pool.r;
      const rs = riverS[k];
      if (inPond) types[k] = T.POND;
      else if (rs === rs && h < rs - 0.02) types[k] = rs - h > 0.8 ? T.DEEP : T.SHALLOW;
      else if (h < -1.2) types[k] = T.DEEP;
      else if (h < SEA_LEVEL) types[k] = T.SHALLOW;
      else if (dV(x, z) < VALLEY_R) types[k] = T.FOREST; // 골짜기 바닥은 정글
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

  const island = {
    seed, heights, types, ponds, pools: [pool], river, valley, cave, waterfalls,
    peaks: peaks.map(({ x, z, h }) => ({ x, z, h })),
    spawn: null, trees: [], rocks: [], logs: [], arches: [], solids: [],
  };

  island.spawn = chooseSpawn(island);
  scatterObstacles(island, rng);
  return island;
}

// 둥근 물웅덩이 파기: 바닥 = level - 0.6, 가장자리 blend*r까지 부드럽게
function carveBasin(heights, p, blend) {
  const lo = p.level - 0.6;
  for (let j = 0; j < GRID; j++) {
    const z = -HALF + j * CELL;
    if (Math.abs(z - p.z) > p.r * blend) continue;
    for (let i = 0; i < GRID; i++) {
      const x = -HALF + i * CELL;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > p.r * blend) continue;
      const k = smoothstep(p.r * blend, p.r * 0.6, d);
      heights[idx(i, j)] = heights[idx(i, j)] * (1 - k) + lo * k;
    }
  }
}

// 강 경로: 4m 걸음, 매 걸음 앞쪽 후보 중 낮고(내리막) 바깥쪽인 곳. 골짜기·연못·동굴·자기 자신은 피함.
function planRiver(rng, hAt, valley, va, caveA, caveB) {
  const side = rng() < 0.5 ? 1 : -1;
  const wa = va + side * (1.4 + rng() * 0.5); // 바깥 방향에서 80~109° 돌린 쪽 능선 밑
  const dir = { x: Math.cos(wa), z: Math.sin(wa) };
  const start = { x: valley.x + dir.x * (VALLEY_R + 24), z: valley.z + dir.z * (VALLEY_R + 24) };
  const pts = [start];
  let head = Math.atan2(dir.z, dir.x);
  const segDist = (px, pz, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
  };
  const cost = (x, z, turn) => {
    // 내리막 + 바깥(바다) 쪽을 강하게 선호 → 웅덩이에서 맴돌지 않음
    let c = hAt(x, z) - 0.3 * Math.hypot(x, z) + Math.abs(turn) * 0.5;
    if (Math.hypot(x - valley.x, z - valley.z) < VALLEY_R + RIDGE_W + 12) c += 100;
    if (segDist(x, z, caveA, caveB) < 22) c += 100;
    for (let i = 0; i < pts.length - 3; i++) if (Math.hypot(x - pts[i].x, z - pts[i].z) < 14) { c += 100; break; }
    return c;
  };
  let reached = false;
  for (let step = 0; step < 80 && !reached; step++) {
    const cur = pts[pts.length - 1];
    let best = null;
    for (const turn of [-0.45, -0.22, 0, 0.22, 0.45]) {
      const a = head + turn;
      const x = cur.x + Math.cos(a) * 4, z = cur.z + Math.sin(a) * 4;
      const c = cost(x, z, turn);
      if (!best || c < best.c) best = { x, z, a, c };
    }
    head = best.a;
    pts.push({ x: best.x, z: best.z });
    if (hAt(best.x, best.z) < -1.5) reached = true;
  }
  // 못 닿았으면 바다 쪽(바깥)으로 곧장
  for (let step = 0; step < 120 && !reached; step++) {
    const cur = pts[pts.length - 1];
    const r = Math.hypot(cur.x, cur.z) || 1;
    pts.push({ x: cur.x + (cur.x / r) * 4, z: cur.z + (cur.z / r) * 4 });
    if (hAt(cur.x, cur.z) < -1.5) reached = true;
  }
  { // 바다 안쪽으로 한 걸음 더
    const a = pts[pts.length - 2], b = pts[pts.length - 1];
    pts.push({ x: b.x + (b.x - a.x), z: b.z + (b.z - a.z) });
  }

  // 수면(하류로 갈수록 낮아짐, 바다 0 아래로는 안 내려감)·폭·깊이·법선
  const n = pts.length;
  let s = hAt(start.x, start.z) - 0.6;
  let len = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (i > 0) {
      s = Math.min(s - 0.01, hAt(p.x, p.z) - 0.6);
      len += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
    }
    p.s = Math.max(0, s);
    p.L = len;
    p.w = i === 0 ? 7.5 : i === 1 ? 6 : 5 + 2 * smoothstep(n - 6, n - 1, i);
    p.depth = i < 2 ? 1.8 : 1.4;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const tl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.nx = -(b.z - a.z) / tl;
    p.nz = (b.x - a.x) / tl;
  }
  // 여울: 강 길이의 30·55·80% 지점
  const fords = [];
  for (const frac of [0.3, 0.55, 0.8]) {
    const i = Math.round(frac * (n - 1));
    if (i >= 3 && i <= n - 4 && !fords.includes(i)) fords.push(i);
  }
  return { pts, fords, dir };
}

// 강바닥 파기. 반환: 칸별 수면 높이(강 폭 안), 아니면 NaN
function carveRiver(heights, river) {
  const { pts, fords } = river;
  const riverS = new Float32Array(GRID * GRID).fill(NaN);
  const fordL = fords.map((i) => pts[i].L);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const pad = 8 + RIVER_BANK;
  const i0 = Math.max(0, Math.floor((minX - pad + HALF) / CELL)), i1 = Math.min(GRID - 1, Math.ceil((maxX + pad + HALF) / CELL));
  const j0 = Math.max(0, Math.floor((minZ - pad + HALF) / CELL)), j1 = Math.min(GRID - 1, Math.ceil((maxZ + pad + HALF) / CELL));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = -HALF + i * CELL, z = -HALF + j * CELL;
      let best = Infinity, bs = 0, bw = 0, bd = 0, bL = 0;
      for (let q = 0; q < pts.length - 1; q++) {
        const a = pts[q], b = pts[q + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
        const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
        if (d < best) {
          best = d;
          bs = a.s + (b.s - a.s) * t;
          bw = a.w + (b.w - a.w) * t;
          bd = a.depth + (b.depth - a.depth) * t;
          bL = a.L + (b.L - a.L) * t;
        }
      }
      if (best >= bw + RIVER_BANK) continue;
      for (const fl of fordL) bd = Math.min(bd, 0.32 + (bd - 0.32) * smoothstep(4.5, 9, Math.abs(bL - fl)));
      const k = idx(i, j);
      const cur = heights[k];
      if (best < bw) {
        const u = best / bw;
        heights[k] = Math.min(cur, bs - bd * (1 - u * u));
        riverS[k] = bs;
      } else if (cur > bs + 0.4) {
        heights[k] = bs + 0.4 + (cur - bs - 0.4) * smoothstep(bw, bw + RIVER_BANK, best);
      }
    }
  }
  return riverS;
}

function chooseSpawn(island) {
  const { ponds } = island;
  let best = null;
  const ok = (x, z, needField) => {
    const t = typeAt(island, x, z);
    if (needField ? t !== T.FIELD : !(t === T.FIELD || t === T.FOREST)) return false;
    if (normalAt(island, x, z).y <= 0.97) return false;
    const v = island.valley;
    if (Math.hypot(x - v.x, z - v.z) < v.r + 35) return false;
    if (island.river.pts.some((p) => Math.hypot(x - p.x, z - p.z) < p.w + 14)) return false;
    if (!ponds.every((p) => Math.hypot(x - p.x, z - p.z) > p.r * 1.6 + 6)) return false;
    if (!needField) return true;
    // 넓은 들판 한가운데(주변 20m 고리의 40% 이상이 들판): 환영 무리와 탁 트인 출발
    let n = 0;
    for (let a = 0; a < 16; a++) if (typeAt(island, x + Math.cos(a * 0.3927) * 20, z + Math.sin(a * 0.3927) * 20) === T.FIELD) n++;
    return n >= 7;
  };
  for (const needField of [true, false]) {
    for (let r = 0; r <= 200 && !best; r += 4) {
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

// 나무·바위·통나무·아치 배치: 다트 던지기 + 공간 해시로 최소 간격 보장
function scatterObstacles(island, rng) {
  const { spawn, ponds, pools, valley, cave } = island;
  const BUCKET = 8;
  const buckets = new Map();
  const key = (bx, bz) => bx * 100003 + bz;
  const inValley = (x, z) => Math.hypot(x - valley.x, z - valley.z) < valley.r - 1;
  const fits = (x, z, r) => {
    const gap = inValley(x, z) ? VALLEY_GAP : TREE_GAP;
    const bx = Math.floor(x / BUCKET), bz = Math.floor(z / BUCKET);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const list = buckets.get(key(bx + dx, bz + dz));
        if (!list) continue;
        for (const o of list) if (Math.hypot(o.x - x, o.z - z) < o.r + r + gap) return false;
      }
    }
    return true;
  };
  const add = (o) => {
    const k = key(Math.floor(o.x / BUCKET), Math.floor(o.z / BUCKET));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(o);
  };
  const segDist = (px, pz) => {
    const dx = cave.bx - cave.ax, dz = cave.bz - cave.az;
    const t = Math.max(0, Math.min(1, ((px - cave.ax) * dx + (pz - cave.az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - cave.ax - dx * t, pz - cave.az - dz * t);
  };
  const clearOf = (x, z, r) =>
    Math.hypot(x - spawn.x, z - spawn.z) >= SPAWN_CLEAR + 2 + r &&
    segDist(x, z) > cave.w + 4 + r &&
    [...ponds, ...pools].every((p) => Math.hypot(x - p.x, z - p.z) >= p.r + 4) &&
    island.waterfalls.every((w) => Math.hypot(x - w.x1, z - w.z1) >= 9);
  const pick = (table) => {
    let q = rng();
    for (const [k, p] of table) { if ((q -= p) < 0) return k; }
    return table[table.length - 1][0];
  };
  const VALLEY_MIX = [['giant', 0.16], ['broad', 0.26], ['banana', 0.2], ['palm', 0.1], ['bamboo', 0.1], ['bush', 0.18]];
  const FOREST_MIX = [['palm', 0.3], ['broad', 0.28], ['bush', 0.2], ['banana', 0.1], ['bamboo', 0.06], ['giant', 0.03], ['flower', 0.03]];
  const FIELD_MIX = [['bush', 0.4], ['palm', 0.35], ['flower', 0.25]];

  const tryTree = (x, z) => {
    const t = typeAt(island, x, z);
    let kind = null;
    if (t === T.FOREST) kind = pick(inValley(x, z) ? VALLEY_MIX : FOREST_MIX);
    else if (t === T.FIELD) { if (rng() < 0.06) kind = pick(FIELD_MIX); }
    else if (t === T.HILL) { if (heightAt(island, x, z) < 17 && rng() < 0.12) kind = rng() < 0.7 ? 'broad' : 'flower'; } // 높은 언덕 꼭대기는 전망을 위해 비움
    if (!kind) return;
    const r = FOOT_R[kind];
    if (!clearOf(x, z, 0) || normalAt(island, x, z).y < 0.8 || !fits(x, z, r)) return;
    const o = { x, z, r, kind };
    add(o);
    island.trees.push(o);
  };
  // 골짜기 먼저(빽빽하게), 그다음 섬 전체
  for (let n = 0; n < 3500; n++) {
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * (valley.r - 1);
    tryTree(valley.x + Math.cos(a) * rr, valley.z + Math.sin(a) * rr);
  }
  for (let n = 0; n < 20000; n++) tryTree((rng() * 2 - 1) * HALF * 0.92, (rng() * 2 - 1) * HALF * 0.92);

  // 쓰러진 통나무(숲): 길이 방향 원 3개로 막음
  for (let n = 0, made = 0; n < 3000 && made < 9; n++) {
    const x = (rng() * 2 - 1) * HALF * 0.9, z = (rng() * 2 - 1) * HALF * 0.9;
    if (typeAt(island, x, z) !== T.FOREST) continue;
    const len = 4.5 + rng() * 2, r = len / 2 + 0.6;
    if (!clearOf(x, z, r) || normalAt(island, x, z).y < 0.9 || !fits(x, z, r)) continue;
    const o = { x, z, r, yaw: rng() * Math.PI, len };
    add(o);
    island.logs.push(o);
    made++;
  }
  // 바위 아치(들판·언덕·해변 평지): 기둥 둘 사이로 차가 지나감
  const archCount = 1 + (rng() < 0.6 ? 1 : 0);
  for (let n = 0; n < 4000 && island.arches.length < archCount; n++) {
    const x = (rng() * 2 - 1) * HALF * 0.85, z = (rng() * 2 - 1) * HALF * 0.85;
    const t = typeAt(island, x, z);
    if (!(t === T.FIELD || t === T.HILL || t === T.BEACH)) continue;
    const yaw = rng() * Math.PI, span = 9, pr = 1.2;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const legs = [-1, 1].map((sd) => ({ x: x + rx * sd * span / 2, z: z + rz * sd * span / 2 }));
    if (legs.some((l) => typeAt(island, l.x, l.z) === T.DEEP || typeAt(island, l.x, l.z) === T.SHALLOW || normalAt(island, l.x, l.z).y < 0.93)) continue;
    const r = span / 2 + pr + 1;
    if (!clearOf(x, z, r) || normalAt(island, x, z).y < 0.93 || !fits(x, z, r)) continue;
    const o = { x, z, r, yaw, span, pr };
    add(o);
    island.arches.push(o);
  }
  // 바위: 숲은 이끼 바위, 그 밖은 바위·돌무더기
  for (let n = 0, made = 0; n < 5000 && made < 100; n++) {
    const x = (rng() * 2 - 1) * HALF * 0.9, z = (rng() * 2 - 1) * HALF * 0.9;
    const t = typeAt(island, x, z);
    if (!(t === T.FIELD || t === T.HILL || t === T.BEACH || t === T.FOREST)) continue;
    const q = rng();
    const kind = t === T.FOREST ? (q < 0.7 ? 'mossy' : 'rock') : q < 0.6 ? 'rock' : q < 0.85 ? 'pile' : 'mossy';
    const r = kind === 'pile' ? 1.0 + rng() * 0.6 : 0.8 + rng() * 1.0;
    if (!clearOf(x, z, r) || !fits(x, z, r)) continue;
    const o = { x, z, r, kind };
    add(o);
    island.rocks.push(o);
    made++;
  }
  // 충돌체: 나무는 줄기만(덤불은 통과), 바위, 통나무 원 3개, 아치 기둥 2개
  island.solids = [
    ...island.trees.filter((t) => t.kind !== 'bush').map((t) => ({ x: t.x, z: t.z, r: TRUNK_R[t.kind], trunk: true })),
    ...island.rocks.map((r) => ({ x: r.x, z: r.z, r: r.r })),
    ...island.logs.flatMap((l) => [-1, 0, 1].map((k) => ({ x: l.x + Math.sin(l.yaw) * k * l.len / 3, z: l.z + Math.cos(l.yaw) * k * l.len / 3, r: 0.5 }))),
    ...island.arches.flatMap((a) => [-1, 1].map((sd) => ({ x: a.x + Math.cos(a.yaw) * sd * a.span / 2, z: a.z - Math.sin(a.yaw) * sd * a.span / 2, r: a.pr }))),
  ];
}
