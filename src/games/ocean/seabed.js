// 해저 생성 — 순수 모델(three 모름).
// 좌표: m, 맵 중심 원점, 수평 x–z, +y 위, 수면 y=0(바닷속은 y<0). 격자 GRID×GRID(2m 간격)에 바닥 높이 저장.
// 구성: 가운데 얕은 산호초 → 비탈 → 깊은 구역(협곡) → 수면까지 솟은 가장자리 둔덕.
// 비밀 장소: 깊은 구역의 수면까지 닿는 바위벽 구덩이(소용돌이로만 진입).
import { mulberry32 } from '../jungle/island.js';
import { PICKUPS } from './collection.js';

export const WORLD_SIZE = 400;
export const GRID = 201;
export const SURFACE_Y = 0;
export const ZONE = { SHALLOW: 'shallow', MID: 'mid', DEEP: 'deep' };
export const SHALLOW_FLOOR = -18;
export const DEEP_FLOOR = -40;

const HALF = WORLD_SIZE / 2;
const CELL = WORLD_SIZE / (GRID - 1);
const SECRET_R = 20; // 비밀 장소 안쪽 반경
const SECRET_WALL = 28; // 벽(수면 높이) 바깥 반경
const SECRET_FLOOR = -40;

// ---------- 노이즈(정글 island.js와 같은 방식) ----------
function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967296) * 2 - 1;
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
  return sum / norm;
}
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// ---------- 조회 ----------
const idx = (i, j) => j * GRID + i;
const toGrid = (v) => (v + HALF) / CELL;

export function floorAt(sea, x, z) {
  const gx = toGrid(x), gz = toGrid(z);
  if (gx < 0 || gz < 0 || gx > GRID - 1 || gz > GRID - 1) return SURFACE_Y;
  const i = Math.min(GRID - 2, Math.floor(gx)), j = Math.min(GRID - 2, Math.floor(gz));
  const fx = gx - i, fz = gz - j;
  const H = sea.heights;
  const a = H[idx(i, j)], b = H[idx(i + 1, j)], c = H[idx(i, j + 1)], d = H[idx(i + 1, j + 1)];
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}

export function zoneAt(sea, x, z) {
  const f = floorAt(sea, x, z);
  if (f > SHALLOW_FLOOR) return ZONE.SHALLOW;
  if (f > DEEP_FLOOR) return ZONE.MID;
  return ZONE.DEEP;
}

export function inSecret(sea, x, z) {
  return Math.hypot(x - sea.secret.x, z - sea.secret.z) < sea.secret.r;
}

// ---------- 생성 ----------
export function generateSeabed(seed) {
  const rng = mulberry32(seed);
  const nSeed = (seed * 7919) | 0;
  const heights = new Float32Array(GRID * GRID);

  const sAng = rng() * Math.PI * 2;
  const secret = { x: Math.sin(sAng) * 155, z: Math.cos(sAng) * 155, r: SECRET_R };

  const baseHeight = (x, z) => {
    const r = Math.hypot(x, z);
    const rw = r + 12 * fbm(x / 60, z / 60, nSeed + 11, 3);
    const reef = -9 + 2.2 * fbm(x / 25, z / 25, nSeed + 23) + 0.8 * fbm(x / 6, z / 6, nSeed + 29, 2);
    const slope = mix(reef, -30 + 3 * fbm(x / 30, z / 30, nSeed + 31), smoothstep(70, 125, rw));
    const ridge = 1 - Math.abs(fbm(x / 50, z / 50, nSeed + 37, 3));
    const canyon = smoothstep(0.82, 0.97, ridge) * 30;
    const deep = -44 + 3 * fbm(x / 35, z / 35, nSeed + 41) - canyon;
    let h = mix(slope, deep, smoothstep(115, 140, rw));
    // 비밀 장소: 안쪽 평평한 바닥, 둘레는 수면까지 닿는 벽
    const d = Math.hypot(x - secret.x, z - secret.z);
    if (d < 22) h = mix(SECRET_FLOOR + fbm(x / 8, z / 8, nSeed + 43, 2), SURFACE_Y, smoothstep(SECRET_R - 1, 22, d));
    else h = mix(h, SURFACE_Y, 1 - smoothstep(SECRET_WALL, SECRET_WALL + 6, d));
    // 가장자리 둔덕
    h = mix(h, 1, smoothstep(178, 196, r));
    return h;
  };
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) heights[idx(i, j)] = baseHeight(-HALF + i * CELL, -HALF + j * CELL);
  }

  const sea = { seed, heights, secret, spawn: null, solids: [], rocks: [], arches: [], bommies: [], corals: [], kelp: [], items: [], vortices: [] };
  const fAt = (x, z) => floorAt(sea, x, z);
  const secretDist = (x, z) => Math.hypot(x - secret.x, z - secret.z);
  const ringPoint = (r0, r1, cx = 0, cz = 0) => {
    const r = Math.sqrt(mix(r0 * r0, r1 * r1, rng())), a = rng() * Math.PI * 2;
    return { x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r };
  };
  // 조건을 만족하는 점을 tries번 안에 찾음(못 찾으면 null)
  const pick = (gen, ok, tries = 800) => {
    for (let t = 0; t < tries; t++) {
      const p = gen();
      if (ok(p)) return p;
    }
    return null;
  };
  const clear = (p, pad) => sea.solids.every((s) => Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) >= s.r + pad);

  // 시작 위치: 중심 근처 산호초, 바닥보다 3m 이상 위
  let sp = pick(() => ringPoint(0, 30), (p) => fAt(p.x, p.z) <= -7.5, 2000) ?? { x: 0, z: 0 };
  sea.spawn = { x: sp.x, y: Math.min(-4, fAt(sp.x, sp.z) + 4), z: sp.z, yaw: rng() * Math.PI * 2 };
  const nearSpawn = (p, d) => Math.hypot(p.x - sea.spawn.x, p.z - sea.spawn.z) < d;

  // 바위
  for (let n = 0; n < 70; n++) {
    const p = pick(() => ringPoint(40, 180), (q) => !nearSpawn(q, 15) && Math.abs(secretDist(q.x, q.z) - 26) > 10 && secretDist(q.x, q.z) > SECRET_R - 4);
    if (!p) continue;
    const r = 1.5 + rng() * 2;
    const rock = { x: p.x, y: fAt(p.x, p.z) - r * 0.4, z: p.z, r };
    sea.rocks.push(rock);
    sea.solids.push(rock);
  }
  // 바위 아치(동굴 입구 느낌): 반원 위 구 13개(겹쳐서 이어진 돌다리처럼)
  for (let n = 0; n < 16; n++) {
    const p = pick(() => ringPoint(100, 176), (q) => secretDist(q.x, q.z) > 45 && !nearSpawn(q, 30));
    if (!p) continue;
    const yaw = rng() * Math.PI * 2, span = 12, height = 9;
    const ux = Math.cos(yaw), uz = -Math.sin(yaw);
    const spheres = [];
    for (let i = 0; i <= 12; i++) {
      const phi = (Math.PI * i) / 12;
      const px = p.x + ux * Math.cos(phi) * (span / 2), pz = p.z + uz * Math.cos(phi) * (span / 2);
      spheres.push({ x: px, y: fAt(px, pz) + Math.sin(phi) * height, z: pz, r: 2.6 });
    }
    sea.arches.push({ x: p.x, z: p.z, yaw, span, height, spheres });
    sea.solids.push(...spheres);
  }

  // 산호 언덕(얕은 구역): 바위 구 3~4개를 뭉친 덩어리, 위에 산호가 덮임. 꼭대기는 수면 아래 여유를 둠.
  for (let n = 0; n < 12; n++) {
    const p = pick(() => ringPoint(15, 80), (q) => {
      q.y = fAt(q.x, q.z);
      return !nearSpawn(q, 22) && q.y < -7 && zoneAt(sea, q.x, q.z) === ZONE.SHALLOW && clear(q, 8);
    });
    if (!p) continue;
    const base = { x: p.x, y: p.y - 0.5, z: p.z, r: 2.6 + rng() * 1.2 };
    const spheres = [base];
    const sides = 1 + Math.floor(rng() * 2);
    for (let i = 0; i < sides; i++) {
      const a = rng() * Math.PI * 2, d = base.r * 0.9;
      const sx = p.x + Math.sin(a) * d, sz = p.z + Math.cos(a) * d;
      spheres.push({ x: sx, y: fAt(sx, sz) - 0.2, z: sz, r: 1.8 + rng() * 0.6 });
    }
    spheres.push({ x: p.x + (rng() - 0.5), y: base.y + base.r * 0.8, z: p.z + (rng() - 0.5), r: 1.5 + rng() * 0.5 });
    sea.bommies.push({ x: p.x, z: p.z, spheres });
    sea.solids.push(...spheres);
  }

  // 산호(얕은 구역)·해초(얕음·중간) — 시각용
  // kind: 0 뇌 1 가지 2 관 3 부채 4 탁자 5 말미잘 6 사슴뿔 7 통 해면
  const HUES = [0.0, 0.03, 0.08, 0.14, 0.48, 0.55, 0.75, 0.83, 0.92];
  const KIND_COUNT = 8;
  const addCoral = (x, y, z, scale) => {
    sea.corals.push({ x, y, z, kind: Math.floor(rng() * KIND_COUNT), scale, hue: HUES[Math.floor(rng() * HUES.length)] });
  };
  const reefOk = (q) => !nearSpawn(q, 6) && zoneAt(sea, q.x, q.z) === ZONE.SHALLOW;
  // 언덕 위: 구 윗면에 촘촘히
  for (const b of sea.bommies) {
    for (const s of b.spheres) {
      const count = Math.round(s.r * 9);
      for (let i = 0; i < count; i++) {
        const th = rng() * 1.1, a = rng() * Math.PI * 2;
        const x = s.x + Math.sin(th) * Math.cos(a) * s.r, z = s.z + Math.sin(th) * Math.sin(a) * s.r;
        addCoral(x, s.y + Math.cos(th) * s.r - 0.15, z, 0.6 + rng() * 1.0);
      }
    }
  }
  // 산호 군락: 몇 곳에 뭉쳐서
  for (let n = 0; n < 28; n++) {
    const c = pick(() => ringPoint(5, 82), reefOk, 50);
    if (!c) continue;
    for (let i = 0; i < 18; i++) {
      const p = pick(() => ringPoint(0, 7, c.x, c.z), reefOk, 10);
      if (p) addCoral(p.x, fAt(p.x, p.z), p.z, 0.8 + rng() * 2);
    }
  }
  // 흩어진 산호
  for (let n = 0; n < 250; n++) {
    const p = pick(() => ringPoint(0, 85), reefOk, 50);
    if (p) addCoral(p.x, fAt(p.x, p.z), p.z, 0.9 + rng() * 2.1);
  }
  for (let n = 0; n < 300; n++) {
    const p = pick(() => ringPoint(30, 130), (q) => !nearSpawn(q, 6) && zoneAt(sea, q.x, q.z) !== ZONE.DEEP, 50);
    if (!p) continue;
    sea.kelp.push({ x: p.x, y: fAt(p.x, p.z), z: p.z, height: 3 + rng() * 6 });
  }

  // 수집품
  let uid = 0;
  const BAND = { shallow: [8, 90], mid: [95, 140], deep: [130, 182] };
  const placeItem = (type, gen, extraOk = () => true) => {
    const p = pick(gen, (q) => {
      q.y = fAt(q.x, q.z) + 0.2;
      return extraOk(q) && clear(q, 0.5) && sea.items.every((it) => Math.hypot(it.x - q.x, it.z - q.z) >= 3);
    });
    if (!p) return;
    sea.items.push({ uid: uid++, type, x: p.x, y: p.y, z: p.z, stuck: PICKUPS[type].stuck, taken: false });
  };
  for (const [type, def] of Object.entries(PICKUPS)) {
    const count = type === 'crown' ? 2 : def.zone === 'shallow' ? 8 : def.zone === 'mid' ? 6 : 4;
    const [r0, r1] = BAND[def.zone];
    for (let n = 0; n < count; n++) {
      placeItem(type, () => ringPoint(r0, r1), (q) => zoneAt(sea, q.x, q.z) === def.zone && secretDist(q.x, q.z) > SECRET_WALL + 6 && !nearSpawn(q, 4));
    }
  }
  for (const [type, count] of [['chest', 2], ['crown', 1], ['crystal', 3]]) {
    for (let n = 0; n < count; n++) placeItem(type, () => ringPoint(0, 16, secret.x, secret.z));
  }

  // 소용돌이 4개
  const vy = (p) => fAt(p.x, p.z) + 4;
  const waterOk = (p) => p.y <= SURFACE_Y - 1.5 && p.y - fAt(p.x, p.z) >= 2 && clear(p, 2.5);
  const withY = (gen) => () => { const p = gen(); p.y = vy(p); return p; };
  const deepGen = withY(() => ringPoint(135, 178));
  const deepOk = (p) => zoneAt(sea, p.x, p.z) === ZONE.DEEP && secretDist(p.x, p.z) > 45 && waterOk(p);
  const shallowGen = withY(() => ringPoint(20, 70));
  const shallowOk = (p) => zoneAt(sea, p.x, p.z) === ZONE.SHALLOW && waterOk(p) && !nearSpawn(p, 15); // 시작하자마자 빨려 들지 않게
  const spots = [
    { from: [shallowGen, shallowOk], to: [deepGen, deepOk], secret: false },
    { from: [deepGen, deepOk], to: [shallowGen, shallowOk], secret: false },
    { from: [deepGen, deepOk], to: [withY(() => ringPoint(0, 6, secret.x, secret.z)), waterOk], secret: true },
    { from: [withY(() => ringPoint(9, 14, secret.x, secret.z)), waterOk], to: [withY(() => ringPoint(12, 25, sea.spawn.x, sea.spawn.z)), shallowOk], secret: false },
  ];
  const farFromVortices = (p, list) => list.every((v) => Math.hypot(p.x - v.x, p.y - v.y, p.z - v.z) >= 10);
  const froms = [];
  for (const s of spots) {
    const p = pick(s.from[0], (q) => s.from[1](q) && farFromVortices(q, froms), 3000);
    froms.push(p ?? { ...sea.spawn });
  }
  spots.forEach((s, i) => {
    const d = pick(s.to[0], (q) => s.to[1](q) && farFromVortices(q, froms), 3000) ?? { ...sea.spawn };
    sea.vortices.push({ uid: i, x: froms[i].x, y: froms[i].y, z: froms[i].z, dest: { x: d.x, y: d.y, z: d.z, yaw: rng() * Math.PI * 2 }, secret: s.secret });
  });

  return sea;
}
