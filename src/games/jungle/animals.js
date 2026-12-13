// 정글 동물 — 순수 모델(three.js 모름). 스폰·배회·접근 반응·비켜서기·터치 행동·탑승·경적.
import { T, mulberry32, typeAt as islandTypeAt } from './island.js';
import { CAR } from './car.js';

export const HONK_RADIUS = 35;
export const AVOID_RADIUS = 7;

const A = (name, dur) => ({ name, dur });

// size: 몸 길이(m) — 충돌·탭 판정 기준. speed: 배회 속도(m/s).
export const SPECIES = {
  elephant: { habitat: 'field', herd: [1, 3], size: 3.2, speed: 0.8, reactRadius: 18, react: 'earFlap', actions: [A('spray', 2.6), A('trumpet', 2.0)], ride: null, flies: false },
  giraffe: { habitat: 'field', herd: [1, 3], size: 2.8, speed: 0.9, reactRadius: 18, react: 'lookAt', actions: [A('eatLeaves', 2.8), A('neckSwing', 2.0)], ride: null, flies: false },
  zebra: { habitat: 'field', herd: [3, 5], size: 2.2, speed: 1.2, reactRadius: 16, react: 'alert', actions: [A('buck', 1.6), A('gallopCircle', 3.0)], ride: null, flies: false },
  lion: { habitat: 'field', herd: [1, 2], size: 2.0, speed: 0.7, reactRadius: 16, react: 'lookAt', actions: [A('yawnRoar', 2.6), A('maneShake', 1.8)], ride: null, flies: false },
  tiger: { habitat: 'forest', herd: [1, 1], size: 2.2, speed: 0.8, reactRadius: 14, react: 'crouchLook', actions: [A('stretch', 2.4), A('roar', 2.0)], ride: null, flies: false },
  monkey: { habitat: 'forest', herd: [2, 3], size: 0.8, speed: 1.4, reactRadius: 12, react: 'hop', actions: [A('backflip', 1.6), A('clapJump', 1.8)], ride: 'roof', flies: false },
  parrot: { habitat: 'forest', herd: [2, 3], size: 0.5, speed: 1.0, reactRadius: 12, react: 'flyUp', actions: [A('flyCircle', 3.0), A('bobDance', 2.0)], ride: 'cab', flies: true },
  crocodile: { habitat: 'pond', herd: [1, 2], size: 3.0, speed: 0.5, reactRadius: 12, react: 'slideIn', actions: [A('snap', 1.6), A('tailSwish', 1.8)], ride: null, flies: false },
  hippo: { habitat: 'pond', herd: [1, 2], size: 3.0, speed: 0.5, reactRadius: 14, react: 'peekUp', actions: [A('submergeBubbles', 3.0), A('yawn', 2.2)], ride: null, flies: false },
  flamingo: { habitat: 'pond', herd: [4, 6], size: 1.0, speed: 0.6, reactRadius: 12, react: 'flutter', actions: [A('flockFly', 3.0), A('oneLeg', 2.4)], ride: 'cargo', flies: true },
};
export const SPECIES_IDS = Object.keys(SPECIES);

const REACT_DUR = 1.6;
const REACT_COOLDOWN = 8;
const HONK_ALONG_DUR = 4;
const HONK_FLY_DUR = 2.5;
const WANDER_RANGE = 15;
const RETURN_SPEED = 3;
const ASIDE_SPEED = 3;
const ASIDE_TIME = 2;
const GROUP_GAP = 25;

const minCarDist = (sp) => CAR.radius + sp.size * 0.4;

// ---------- 스폰 ----------
export function spawnAnimals(island, seed) {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const tAt = (x, z) => islandTypeAt(island, x, z);
  const animals = [];
  const centers = []; // 들판/숲 무리 중심(서로 GROUP_GAP 이상)
  let uid = 0;

  const freeOfTrees = (x, z, sp) =>
    island.trees.every((t) => Math.hypot(t.x - x, t.z - z) >= t.r + sp.size * 0.35 + 0.5) &&
    island.rocks.every((t) => Math.hypot(t.x - x, t.z - z) >= t.r + sp.size * 0.35 + 0.5);
  const awayFromSpawn = (x, z, sp) => Math.hypot(x - island.spawn.x, z - island.spawn.z) >= minCarDist(sp) + 3;

  const fitsHabitat = (id, x, z, pond) => {
    const sp = SPECIES[id];
    if (sp.habitat === 'field') return tAt(x, z) === T.FIELD;
    if (sp.habitat === 'forest') return tAt(x, z) === T.FOREST;
    return Math.hypot(x - pond.x, z - pond.z) <= pond.r + 8 && tAt(x, z) !== T.DEEP;
  };
  const okSpot = (id, x, z, pond) => fitsHabitat(id, x, z, pond) && freeOfTrees(x, z, SPECIES[id]) && awayFromSpawn(x, z, SPECIES[id]);

  const placeGroup = (id, cx, cz, pond) => {
    const sp = SPECIES[id];
    const n = sp.herd[0] + Math.floor(rng() * (sp.herd[1] - sp.herd[0] + 1));
    for (let k = 0; k < n; k++) {
      let x = cx, z = cz;
      for (let tries = 0; tries < 30; tries++) {
        const a = rng() * Math.PI * 2, r = k === 0 ? 0 : 2 + rng() * 4;
        const px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r;
        if (okSpot(id, px, pz, pond)) { x = px; z = pz; break; }
      }
      animals.push(makeAnimal(uid++, id, x, z, rng() * Math.PI * 2, pond));
    }
  };

  const findCenter = (id, near) => {
    const sp = SPECIES[id];
    for (let tries = 0; tries < 3000; tries++) {
      let x, z;
      if (near) {
        const a = rng() * Math.PI * 2, r = 12 + rng() * 22;
        x = near.x + Math.cos(a) * r;
        z = near.z + Math.sin(a) * r;
      } else {
        x = (rng() * 2 - 1) * 180;
        z = (rng() * 2 - 1) * 180;
      }
      if (!okSpot(id, x, z)) continue;
      if (centers.some((c) => Math.hypot(c.x - x, c.z - z) < GROUP_GAP)) continue;
      if (!near && Math.hypot(x - island.spawn.x, z - island.spawn.z) < 20) continue;
      return { x, z, sp };
    }
    return null;
  };

  // 시작점 근처 환영 무리(코끼리 또는 얼룩말)
  const welcome = rng() < 0.5 ? 'elephant' : 'zebra';
  const groupsLeft = {};
  for (const id of SPECIES_IDS) groupsLeft[id] = 1 + (rng() < 0.5 ? 1 : 0);
  const wc = findCenter(welcome, island.spawn);
  if (wc) {
    centers.push(wc);
    placeGroup(welcome, wc.x, wc.z);
    groupsLeft[welcome]--;
  }

  for (const id of SPECIES_IDS) {
    const sp = SPECIES[id];
    for (let g = 0; g < groupsLeft[id]; g++) {
      if (sp.habitat === 'pond') {
        const pond = island.ponds[Math.floor(rng() * island.ponds.length)];
        let placed = false;
        for (let tries = 0; tries < 200 && !placed; tries++) {
          const a = rng() * Math.PI * 2, r = pond.r * (0.4 + rng() * 0.8);
          const x = pond.x + Math.cos(a) * r, z = pond.z + Math.sin(a) * r;
          if (okSpot(id, x, z, pond)) { placeGroup(id, x, z, pond); placed = true; }
        }
        if (!placed) placeGroup(id, pond.x, pond.z, pond);
      } else {
        const c = findCenter(id);
        if (c) { centers.push(c); placeGroup(id, c.x, c.z); }
      }
    }
    // 어떤 경우에도 종마다 최소 1마리
    if (!animals.some((a) => a.species === id)) {
      const c = findCenter(id) || { x: island.spawn.x + 20, z: island.spawn.z };
      placeGroup(id, c.x, c.z, island.ponds[0]);
    }
  }
  return animals;
}

function makeAnimal(uid, species, x, z, yaw, pond) {
  return {
    uid, species, x, z, yaw,
    homeX: x, homeZ: z,
    pond: pond || null,
    state: 'idle',
    action: null,
    actionT: 0,
    actionIdx: 0,
    reactCooldown: 0,
    near: false,
    timer: 1 + (uid % 5),
    tx: x, tz: z,
    asideX: 0, asideZ: 0,
    slot: null,
  };
}

// ---------- 시간 진행 ----------
export function stepAnimals(animals, ctx, dt) {
  const { car, typeAt } = ctx;
  const events = [];
  const cfx = Math.sin(car.yaw), cfz = Math.cos(car.yaw);
  for (const a of animals) {
    if (a.state === 'riding') continue;
    const sp = SPECIES[a.species];
    a.reactCooldown = Math.max(0, a.reactCooldown - dt);
    const dx = a.x - car.x, dz = a.z - car.z;
    const d = Math.hypot(dx, dz);

    // 비켜서기: 다가오는 차의 전방 ±60°
    if (d < AVOID_RADIUS && car.speed > 0.5 && a.state !== 'aside' && a.state !== 'returning') {
      const cosA = d > 1e-6 ? (dx * cfx + dz * cfz) / d : 1;
      if (cosA > 0.5) {
        const side = dx * cfz - dz * cfx >= 0 ? 1 : -1; // 차 진행 방향 기준 어느 쪽에 있나
        a.asideX = cfz * side;
        a.asideZ = -cfx * side;
        a.state = 'aside';
        a.actionT = ASIDE_TIME;
        a.action = null;
      }
    }

    // 접근 반응(한 번만)
    if (d < sp.reactRadius) {
      if (!a.near && a.reactCooldown <= 0 && (a.state === 'idle' || a.state === 'wander')) {
        a.state = 'react';
        a.action = sp.react;
        a.actionT = REACT_DUR;
        a.reactCooldown = REACT_COOLDOWN;
        a.yaw = Math.atan2(-dx, -dz);
        events.push({ type: 'react', animal: a });
      }
      a.near = true;
    } else if (d > sp.reactRadius * 1.2) {
      a.near = false;
    }

    switch (a.state) {
      case 'idle':
        a.timer -= dt;
        if (a.timer <= 0) pickWanderTarget(a, sp, typeAt);
        break;
      case 'wander':
        if (moveToward(a, a.tx, a.tz, sp.speed, dt)) { a.state = 'idle'; a.timer = 2 + ((a.uid * 7) % 5); }
        break;
      case 'react':
      case 'action':
        if (a.action === 'runAlongside') {
          const rx = -Math.cos(car.yaw), rz = Math.sin(car.yaw);
          moveToward(a, car.x + rx * 6, car.z + rz * 6, Math.max(6, car.speed * 1.2), dt);
        }
        a.actionT -= dt;
        if (a.actionT <= 0) { a.state = 'idle'; a.action = null; a.timer = 1.5; }
        break;
      case 'aside':
        a.x += a.asideX * ASIDE_SPEED * dt;
        a.z += a.asideZ * ASIDE_SPEED * dt;
        a.yaw = Math.atan2(a.asideX, a.asideZ);
        a.actionT -= dt;
        if (a.actionT <= 0) { a.state = 'idle'; a.timer = 2; }
        break;
      case 'returning':
        if (moveToward(a, a.homeX, a.homeZ, RETURN_SPEED, dt)) { a.state = 'idle'; a.timer = 2; }
        break;
    }

    // 차와 절대 겹치지 않게 보정
    const md = minCarDist(sp);
    const ex = a.x - car.x, ez = a.z - car.z;
    const e = Math.hypot(ex, ez);
    if (e < md) {
      const ux = e > 1e-6 ? ex / e : -cfz, uz = e > 1e-6 ? ez / e : cfx;
      a.x = car.x + ux * md;
      a.z = car.z + uz * md;
    }
  }
  return events;
}

function moveToward(a, tx, tz, speed, dt) {
  const dx = tx - a.x, dz = tz - a.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.5) return true;
  const s = Math.min(d, speed * dt);
  a.x += (dx / d) * s;
  a.z += (dz / d) * s;
  a.yaw = Math.atan2(dx, dz);
  return false;
}

function pickWanderTarget(a, sp, typeAt) {
  for (let i = 0; i < 5; i++) {
    const ang = ((a.uid * 37 + i * 101 + Math.floor(a.x * 13)) % 360) * (Math.PI / 180);
    const r = 3 + ((a.uid * 11 + i * 17) % (WANDER_RANGE - 3));
    const x = a.homeX + Math.cos(ang) * r, z = a.homeZ + Math.sin(ang) * r;
    const t = typeAt(x, z);
    const ok =
      sp.habitat === 'field' ? t === T.FIELD :
      sp.habitat === 'forest' ? t === T.FOREST :
      a.pond ? Math.hypot(x - a.pond.x, z - a.pond.z) <= a.pond.r + 8 && t !== T.DEEP : t !== T.DEEP;
    if (ok) { a.tx = x; a.tz = z; a.state = 'wander'; return; }
  }
  a.timer = 3;
}

// ---------- 터치 / 경적 / 탑승 ----------
export function rideSlots(animals) {
  const s = { roof: null, cab: null, cargo: null };
  for (const a of animals) if (a.state === 'riding') s[a.slot] = a;
  return s;
}

export function pokeAnimal(animals, animal, car) {
  const sp = SPECIES[animal.species];
  if (animal.state === 'riding') {
    const rx = -Math.cos(car.yaw), rz = Math.sin(car.yaw);
    animal.x = car.x + rx * (CAR.radius + 1.5);
    animal.z = car.z + rz * (CAR.radius + 1.5);
    animal.state = 'returning';
    animal.slot = null;
    animal.action = null;
    return { sound: animal.species, action: sp.react, ride: 'leave' };
  }
  if (sp.ride && !rideSlots(animals)[sp.ride]) {
    animal.state = 'riding';
    animal.slot = sp.ride;
    animal.action = null;
    return { sound: animal.species, action: sp.react, ride: 'board' };
  }
  const act = sp.actions[animal.actionIdx % sp.actions.length];
  animal.actionIdx++;
  animal.state = 'action';
  animal.action = act.name;
  animal.actionT = act.dur;
  animal.yaw = Math.atan2(car.x - animal.x, car.z - animal.z);
  return { sound: animal.species, action: act.name, ride: null };
}

export function honk(animals, car) {
  const hit = [];
  for (const a of animals) {
    if (a.state === 'riding') continue;
    if (Math.hypot(a.x - car.x, a.z - car.z) > HONK_RADIUS) continue;
    const sp = SPECIES[a.species];
    a.state = 'react';
    if (a.species === 'zebra') { a.action = 'runAlongside'; a.actionT = HONK_ALONG_DUR; }
    else if (sp.flies) { a.action = 'flyUp'; a.actionT = HONK_FLY_DUR; }
    else { a.action = sp.react; a.actionT = REACT_DUR; a.yaw = Math.atan2(car.x - a.x, car.z - a.z); }
    hit.push(a);
  }
  return hit;
}
