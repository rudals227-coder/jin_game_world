// 진이 잠수함 물리 — 순수 모델(three 모름). 실패 요소 없음: 부딪혀도 밀려나거나 미끄러질 뿐.
// yaw 전방 = (sin yaw, cos yaw) (x,z). 왼쪽(turn>0)이면 yaw 증가(정글 차와 같은 부호).
// 입력: { turn: -1..1 (왼쪽 +), move: -1..1 (앞 +), lift: -1..1 (위 +) }
// 입력이 없으면 속도가 0으로 수렴해 그 자리에 떠 있다(가라앉거나 뜨지 않음).
import { floorAt, SURFACE_Y, WORLD_SIZE } from './seabed.js';

export const SUB = {
  maxSpeed: 8.5,
  reverseMax: 4,
  accel: 6,
  drag: 3.5,
  turnRate: 1.4,
  turnResp: 5,
  vMax: 4.5,
  vAccel: 7,
  vDrag: 5,
  maxTilt: 0.55, // 위아래로 갈 때 앞코를 숙이는/드는 최대 각(라디안, 약 30°)
  radius: 1.3,
  clearance: 1.2,
  ceiling: SURFACE_Y - 1.2,
  maxClimb: 1.5, // 이동거리당 자동으로 타고 올라갈 수 있는 바닥 경사
};

const MAX_DT = 0.05;
const LIMIT = WORLD_SIZE / 2 - 4;

export function createSub(spawn) {
  return { x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw, speed: 0, vy: 0, turn: 0, propSpin: 0, tilt: 0, bumped: false };
}

// 속도 v를 목표 target으로 rate만큼 다가가게
const approach = (v, target, rate) => (v < target ? Math.min(target, v + rate) : Math.max(target, v - rate));

// 구 장애물 밖으로 밀어냄. 밀었으면 true.
export function pushOut(sub, solids) {
  let hit = false;
  for (const s of solids) {
    const dx = sub.x - s.x, dy = sub.y - s.y, dz = sub.z - s.z;
    const min = s.r + SUB.radius;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2);
    hit = true;
    if (d < 1e-6) { sub.y = s.y + min; continue; }
    const k = (min - d) / d;
    sub.x += dx * k;
    sub.y += dy * k;
    sub.z += dz * k;
  }
  return hit;
}

const overlaps = (sub, solids) => solids.some((s) => Math.hypot(sub.x - s.x, sub.y - s.y, sub.z - s.z) < s.r + SUB.radius - 0.02);

export function stepSub(sub, input, sea, dt) {
  dt = Math.min(dt, MAX_DT);
  const ev = { bumped: false };

  // 회전
  sub.turn += (input.turn - sub.turn) * Math.min(1, SUB.turnResp * dt);
  sub.yaw += sub.turn * SUB.turnRate * dt;

  // 전후·상하 속도
  const target = input.move > 0 ? input.move * SUB.maxSpeed : input.move * SUB.reverseMax;
  sub.speed = approach(sub.speed, target, (input.move !== 0 ? SUB.accel : SUB.drag) * dt);
  sub.vy = approach(sub.vy, input.lift * SUB.vMax, (input.lift !== 0 ? SUB.vAccel : SUB.vDrag) * dt);

  const prev = { x: sub.x, y: sub.y, z: sub.z };
  const need = (x, z) => floorAt(sea, x, z) + SUB.clearance;

  // 상하
  if (sub.vy !== 0) {
    const ny = sub.y + sub.vy * dt;
    const lo = need(sub.x, sub.z);
    sub.y = Math.min(SUB.ceiling, Math.max(lo, ny));
    if (sub.y !== ny) sub.vy = 0;
  }

  // 수평: 축 분리 시도(막힌 축만 멈추고 다른 축으로 미끄러짐)
  const dx = Math.sin(sub.yaw) * sub.speed * dt, dz = Math.cos(sub.yaw) * sub.speed * dt;
  const tryMove = (nx, nz, dist) => {
    if (Math.abs(nx) > LIMIT || Math.abs(nz) > LIMIT) return false;
    const n = need(nx, nz);
    if (n > SUB.ceiling) return false;
    if (n > sub.y) {
      if (n - sub.y > SUB.maxClimb * dist + 1e-6) return false;
      sub.y = n; // 경사를 타고 부드럽게 올라감
    }
    sub.x = nx;
    sub.z = nz;
    return true;
  };
  if (dx !== 0 && !tryMove(sub.x + dx, sub.z, Math.abs(dx))) ev.bumped = true;
  if (dz !== 0 && !tryMove(sub.x, sub.z + dz, Math.abs(dz))) ev.bumped = true;

  // 바위·아치
  if (pushOut(sub, sea.solids)) {
    ev.bumped = true;
    const lo = need(sub.x, sub.z);
    sub.y = Math.min(SUB.ceiling, Math.max(lo, sub.y));
    const bad = Math.abs(sub.x) > LIMIT || Math.abs(sub.z) > LIMIT || lo > SUB.ceiling || overlaps(sub, sea.solids);
    if (bad) { sub.x = prev.x; sub.y = prev.y; sub.z = prev.z; }
  }
  if (ev.bumped) sub.speed *= 0.5;

  // 시각용 값
  // 내려가면 앞코를 숙이고(+), 올라가면 든다(−)
  sub.tilt += ((-sub.vy / SUB.vMax) * SUB.maxTilt - sub.tilt) * Math.min(1, dt * 5);
  sub.propSpin += (sub.speed * 2.5 + Math.abs(sub.vy) * 1.5 + Math.abs(sub.turn) * 2) * dt;
  sub.bumped = ev.bumped;
  return ev;
}
