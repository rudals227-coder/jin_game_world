// 수중생물 11종 — 스폰·이동·반응·톡 행동. 순수 모델(three 모름). 위험한 생물 없음.
// move: swim(물속을 헤엄) / floor(바닥을 걷기) / hover(제자리 근처 둥둥).
// 같은 종은 한 무리로 모여 있어 빈 바다를 오래 헤매지 않게 한다.
import { mulberry32 } from '../jungle/island.js';
import { floorAt, zoneAt, SURFACE_Y, WORLD_SIZE } from './seabed.js';

export const SPECIES = {
  fish: { name: '열대어 떼', zone: 'shallow', move: 'swim', speed: 2.5, count: 6, size: 1.5 },
  turtle: { name: '바다거북', zone: 'shallow', move: 'swim', speed: 0.8, count: 3, size: 1.2 },
  dolphin: { name: '돌고래', zone: 'shallow', move: 'swim', speed: 4, count: 2, size: 2.5 },
  crab: { name: '게', zone: 'shallow', move: 'floor', speed: 0.6, count: 5, size: 0.5 },
  seahorse: { name: '해마', zone: 'shallow', move: 'hover', speed: 0.3, count: 4, size: 0.4 },
  octopus: { name: '문어', zone: 'mid', move: 'floor', speed: 0.3, count: 3, size: 1.2 },
  ray: { name: '가오리', zone: 'mid', move: 'swim', speed: 1.5, count: 3, size: 2.5 },
  shark: { name: '상어', zone: 'mid', move: 'swim', speed: 4, count: 2, size: 3 },
  jelly: { name: '해파리', zone: 'deep', move: 'hover', speed: 0.3, count: 8, size: 0.8 },
  angler: { name: '아귀', zone: 'deep', move: 'swim', speed: 0.8, count: 3, size: 1 },
  whale: { name: '고래', zone: 'deep', move: 'swim', speed: 2, count: 1, size: 14 },
};
export const SPECIES_IDS = Object.keys(SPECIES);

export const AVOID_R = 4;
export const ACT_TIME = 1.6;

const ACTIONS = { fish: 'scatter', turtle: 'hide', dolphin: 'flip', crab: 'claws', seahorse: 'curl', octopus: 'ink', ray: 'soar', shark: 'swerve', jelly: 'glow', angler: 'chomp', whale: 'sing' };
const BAND = { shallow: [10, 85], mid: [95, 135], deep: [135, 180] };
const ROAM = { swim: 30, floor: 12, hover: 4 };
const LIMIT = WORLD_SIZE / 2 - 5;
const TOP = SURFACE_Y - 1;
const FOLLOW_R = 25;
const PATROL_R = 20;

const minClear = (sp) => Math.max(0.3, SPECIES[sp].size * 0.3);

// 생물마다 독립 난수(결정적)
const rnd = (c) => {
  let x = c.rs | 0;
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  c.rs = x;
  return ((x >>> 0) % 100000) / 100000;
};

// (x,z)가 이 생물이 있을 수 있는 곳인가(맵 안, 바닥+여유가 수면 아래)
const canBe = (sea, sp, x, z) => Math.abs(x) < LIMIT && Math.abs(z) < LIMIT && floorAt(sea, x, z) + minClear(sp) <= TOP - 0.5;

// 종별 높이 범위 [lo, hi] — 매 프레임 생물마다 불려서 새 배열 대신 RANGE를 재사용해 돌려줌
const RANGE = [0, 0];
function yRange(sea, sp, x, z) {
  const f = floorAt(sea, x, z), m = minClear(sp), mv = SPECIES[sp].move;
  if (mv === 'floor') { RANGE[0] = f + m; RANGE[1] = f + m; }
  else if (mv === 'hover') { RANGE[0] = f + Math.max(1, m); RANGE[1] = Math.min(TOP - 1, f + 6); }
  else { RANGE[0] = f + Math.max(2, m); RANGE[1] = TOP - 1; }
  return RANGE;
}

function pickWaypoint(c, sea) {
  const r = ROAM[SPECIES[c.species].move];
  for (let t = 0; t < 20; t++) {
    const a = rnd(c) * Math.PI * 2, d = Math.sqrt(rnd(c)) * r;
    const x = c.home.x + Math.sin(a) * d, z = c.home.z + Math.cos(a) * d;
    if (!canBe(sea, c.species, x, z)) continue;
    const yr = yRange(sea, c.species, x, z), lo = yr[0], hi = yr[1];
    c.wp = { x, y: lo + rnd(c) * Math.max(0, hi - lo), z };
    c.wpT = 0;
    return;
  }
  c.wp = { x: c.home.x, y: c.home.y, z: c.home.z };
  c.wpT = 0;
}

export function spawnCreatures(sea, seed) {
  const rng = mulberry32((seed * 31 + 7) >>> 0);
  const sd = (x, z) => Math.hypot(x - sea.secret.x, z - sea.secret.z);
  const ring = (r0, r1, cx = 0, cz = 0) => {
    const r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * rng()), a = rng() * Math.PI * 2;
    return { x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r };
  };
  const list = [];
  let uid = 0;
  for (const id of SPECIES_IDS) {
    const sp = SPECIES[id];
    const ok = (p) => zoneAt(sea, p.x, p.z) === sp.zone && sd(p.x, p.z) > 40 && canBe(sea, id, p.x, p.z);
    let center = null;
    for (let t = 0; t < 2000 && !center; t++) { const p = ring(...BAND[sp.zone]); if (ok(p)) center = p; }
    center ??= { x: 0, z: 0 };
    for (let n = 0; n < sp.count; n++) {
      let p = null;
      for (let t = 0; t < 500 && !p; t++) { const q = ring(0, 25, center.x, center.z); if (ok(q)) p = q; }
      p ??= center;
      const yr = yRange(sea, id, p.x, p.z), lo = yr[0], hi = yr[1];
      const y = lo + rng() * Math.max(0, hi - lo);
      const c = { uid: uid++, species: id, x: p.x, y, z: p.z, yaw: rng() * Math.PI * 2, home: { x: center.x, y, z: center.z }, state: 'idle', action: null, t: 0, rs: (Math.floor(rng() * 0x7fffffff) | 1), wp: null, wpT: 0, patrol: rng() * Math.PI * 2 };
      list.push(c);
    }
  }
  return list;
}

// 원하는 속도(vx,vy,vz)로 이동. 갈 수 없는 곳이면 수평 이동을 멈추고 새 목적지.
function move(c, sea, vx, vy, vz, dt) {
  const nx = c.x + vx * dt, nz = c.z + vz * dt;
  if (canBe(sea, c.species, nx, nz)) { c.x = nx; c.z = nz; }
  else if (c.state === 'idle') pickWaypoint(c, sea);
  const yr = yRange(sea, c.species, c.x, c.z), lo = yr[0], hi = yr[1];
  const mv = SPECIES[c.species].move;
  c.y = mv === 'floor' ? lo : Math.min(TOP, Math.max(floorAt(sea, c.x, c.z) + minClear(c.species), c.y + vy * dt));
  if (mv !== 'floor' && c.state === 'idle') c.y = Math.min(Math.max(c.y, Math.min(lo, hi)), Math.max(hi, lo));
  const h = Math.hypot(vx, vz);
  if (h > 0.05 && !(c.species === 'crab')) {
    const target = Math.atan2(vx, vz);
    let d = (target - c.yaw) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    c.yaw += d * Math.min(1, dt * 4);
  }
}

// 목표점 쪽으로 speed 속도 [vx, vy, vz, 거리] — VEL을 재사용해 돌려줌(프레임당 할당 방지)
const VEL = [0, 0, 0, 0];
function toward(c, tx, ty, tz, speed) {
  const dx = tx - c.x, dy = ty - c.y, dz = tz - c.z;
  const d = Math.hypot(dx, dy, dz);
  const k = d < 1e-6 ? 0 : Math.min(speed, d * 2) / d;
  VEL[0] = dx * k; VEL[1] = dy * k; VEL[2] = dz * k; VEL[3] = d < 1e-6 ? 0 : d;
  return VEL;
}

export function stepCreatures(list, ctx, dt) {
  const { sub, sea } = ctx;
  for (const c of list) {
    const sp = SPECIES[c.species];
    const dSub = Math.hypot(c.x - sub.x, c.y - sub.y, c.z - sub.z);

    if (c.state === 'act') {
      c.t += dt;
      if (c.action === 'ink') {
        const v = toward(c, c.x + (c.x - sub.x), c.y, c.z + (c.z - sub.z), 5), vx = v[0], vy = v[1], vz = v[2];
        move(c, sea, vx, vy, vz, dt);
      } else if (c.action === 'soar') move(c, sea, Math.sin(c.yaw) * 2, 1.5, Math.cos(c.yaw) * 2, dt);
      else move(c, sea, 0, 0, 0, dt);
      if (c.t >= ACT_TIME) { c.state = 'idle'; c.action = null; c.t = 0; pickWaypoint(c, sea); }
      continue;
    }

    // 너무 가까우면 비켜섬
    if (dSub < AVOID_R) {
      c.state = 'avoid';
      const away = Math.max(3, sp.speed * 1.5);
      const k = away / Math.max(dSub, 1e-3);
      let vx = (c.x - sub.x) * k, vy = (c.y - sub.y) * k, vz = (c.z - sub.z) * k;
      if (dSub < 1e-3) { vx = away; vy = 0; vz = 0; }
      move(c, sea, vx, vy, vz, dt);
      continue;
    }
    if (c.state === 'avoid') { c.state = 'idle'; pickWaypoint(c, sea); }

    // 돌고래: 가까우면 잠수함 옆 6m를 따라옴
    if (c.species === 'dolphin' && dSub < FOLLOW_R) {
      c.state = 'follow';
      const sx = sub.x + Math.cos(sub.yaw) * 6, sz = sub.z - Math.sin(sub.yaw) * 6;
      const v = toward(c, sx, sub.y, sz, 7), vx = v[0], vy = v[1], vz = v[2];
      move(c, sea, vx, vy, vz, dt);
      continue;
    }
    if (c.state === 'follow') { c.state = 'idle'; c.home = { x: c.x, y: c.y, z: c.z }; pickWaypoint(c, sea); }

    // 상어: home 둘레 순찰
    if (c.species === 'shark') {
      c.patrol += (sp.speed / PATROL_R) * dt;
      const tx = c.home.x + Math.sin(c.patrol) * PATROL_R, tz = c.home.z + Math.cos(c.patrol) * PATROL_R;
      const v = toward(c, tx, c.home.y, tz, sp.speed * 1.2), vx = v[0], vy = v[1], vz = v[2];
      move(c, sea, vx, vy, vz, dt);
      continue;
    }

    // 평소: 목적지 배회
    if (!c.wp) pickWaypoint(c, sea);
    c.wpT += dt;
    const v = toward(c, c.wp.x, c.wp.y, c.wp.z, sp.speed), vx = v[0], vy = v[1], vz = v[2], d = v[3];
    if (d < 1 || c.wpT > 25) pickWaypoint(c, sea);
    move(c, sea, vx, vy, vz, dt);
  }
}

export function pokeCreature(c) {
  c.state = 'act';
  c.action = ACTIONS[c.species];
  c.t = 0;
  return { sound: c.species, action: c.action };
}
