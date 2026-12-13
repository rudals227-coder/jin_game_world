// 진이 블록 차 — 아케이드식 물리. 순수 모델(three.js 모름).
// yaw 전방 = (sin yaw, cos yaw) (x,z). 오른쪽 = yaw - π/2.
import { T } from './island.js';

export const CAR = {
  maxSpeed: 14,
  accel: 8,
  decel: 6,
  turnRate: 1.8,
  radius: 2.0,
  wheelRadius: 0.47, // 사진 비율(carBricks WHEEL.radius 7.3플레이트)
  wheelBase: 1.95, // 13스터드
  track: 1.56, // 10.4스터드
};

const DEADZONE = 0.15;
const WATER_BRAKE = 12; // m/s², 물·해안 제동
const LOOKAHEAD = 14; // m, 22m/s에서도 멈출 수 있는 거리
const MAX_DT = 0.05;
const WATER_CAP = 0.35;
const STUCK_TIME = 1.5;
const STUCK_DIST = 0.3;

const wrap = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};

// 조이스틱(x 오른쪽+, y 위+) → 월드 목표 yaw. camYaw = 카메라가 바라보는 yaw(누르기 시작 시 고정값).
export function stickToYaw(stick, camYaw) {
  if (Math.hypot(stick.x, stick.y) < DEADZONE) return null;
  return wrap(camYaw - Math.atan2(stick.x, stick.y));
}

export function createCar(spawn) {
  return {
    x: spawn.x,
    z: spawn.z,
    y: 0,
    yaw: spawn.yaw,
    speed: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
    bounce: 0,
    bounceV: 0,
    stuckTime: 0,
    stuckRef: { x: spawn.x, z: spawn.z },
    inWater: false,
    _init: false,
  };
}

const isWater = (t) => t === T.SHALLOW || t === T.POND;

function overlaps(x, z, obstacles) {
  return obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + CAR.radius);
}

export function stepCar(car, input, world, dt) {
  dt = Math.min(dt, MAX_DT);
  const ev = { bump: false, splash: false, recovered: false };
  const { heightAt, typeAt, obstacles } = world;
  const throttle = Math.max(0, Math.min(1, input.throttle || 0));

  if (!car._init) {
    settle(car, heightAt, 0);
    car._init = true;
  }

  // 회전
  let turnFactor = 1;
  if (input.targetYaw != null && throttle > 0) {
    const diff = wrap(input.targetYaw - car.yaw);
    const stepA = Math.min(Math.abs(diff), CAR.turnRate * dt);
    car.yaw = wrap(car.yaw + Math.sign(diff) * stepA);
    const rest = Math.abs(wrap(input.targetYaw - car.yaw));
    if (rest > Math.PI / 2) turnFactor = Math.max(0.3, Math.cos(rest));
  }

  // 경사
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  const grade = heightAt(car.x + fx, car.z + fz) - heightAt(car.x, car.z);
  const slopeFactor = Math.min(1.6, Math.max(0.25, 1 - grade * 1.5));

  let target = throttle * CAR.maxSpeed * slopeFactor * turnFactor;
  let decel = CAR.decel;
  // 바다: 앞쪽 깊은 물까지 남은 거리로 제동 가능한 속도를 구해 미리 부드럽게 멈춤(보이지 않는 벽 방지)
  const deepDist = distToDeep(car, fx, fz, typeAt);
  car.atShore = deepDist < Infinity && deepDist < 1.5;
  if (deepDist < Infinity) {
    target = Math.min(target, Math.sqrt(2 * WATER_BRAKE * Math.max(0, deepDist - 1)));
    decel = WATER_BRAKE;
  }
  if (car.inWater) {
    target = Math.min(target, CAR.maxSpeed * WATER_CAP);
    decel = WATER_BRAKE;
  }
  if (car.speed < target) car.speed = Math.min(target, car.speed + CAR.accel * dt);
  else car.speed = Math.max(target, car.speed - decel * dt);

  // 이동 (깊은 물은 진입 불가)
  let nx = car.x + fx * car.speed * dt;
  let nz = car.z + fz * car.speed * dt;
  const nt = typeAt(nx, nz);
  if (nt === T.DEEP) {
    car.speed = 0;
    nx = car.x;
    nz = car.z;
  }
  const wasInWater = car.inWater;
  car.inWater = isWater(typeAt(nx, nz));
  if (car.inWater && !wasInWater) ev.splash = true;

  // 장애물: 밀어내고 부드럽게 튕김
  for (const o of obstacles) {
    const dx = nx - o.x, dz = nz - o.z;
    const d = Math.hypot(dx, dz);
    const min = o.r + CAR.radius;
    if (d < min) {
      const ux = d > 1e-6 ? dx / d : -fx, uz = d > 1e-6 ? dz / d : -fz;
      nx = o.x + ux * min;
      nz = o.z + uz * min;
      car.speed *= 0.3;
      ev.bump = true;
    }
  }
  car.x = nx;
  car.z = nz;
  car.wheelSpin += (car.speed * dt) / CAR.wheelRadius;

  // 멈춤 복구
  if (throttle > 0.5 && !car.atShore) {
    if (Math.hypot(car.x - car.stuckRef.x, car.z - car.stuckRef.z) > STUCK_DIST) {
      car.stuckRef = { x: car.x, z: car.z };
      car.stuckTime = 0;
    } else {
      car.stuckTime += dt;
      if (car.stuckTime >= STUCK_TIME && recover(car, world)) ev.recovered = true;
    }
  } else {
    car.stuckRef = { x: car.x, z: car.z };
    car.stuckTime = 0;
  }

  settle(car, heightAt, dt);
  return ev;
}

// 진행 방향으로 0.5m 간격, 최대 LOOKAHEAD m까지 살펴 깊은 물까지의 거리(없으면 Infinity)
function distToDeep(car, fx, fz, typeAt) {
  for (let d = 0.5; d <= LOOKAHEAD; d += 0.5) {
    if (typeAt(car.x + fx * d, car.z + fz * d) === T.DEEP) return d;
  }
  return Infinity;
}

function recover(car, { typeAt, obstacles }) {
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  for (const dist of [3, 2, 1]) {
    for (const side of [0, 0.6, -0.6, 1.2, -1.2]) {
      const a = Math.atan2(-fx, -fz) + side; // 뒤쪽 방향 ± 각도
      const x = car.x + Math.sin(a) * dist, z = car.z + Math.cos(a) * dist;
      if (typeAt(x, z) === T.DEEP || overlaps(x, z, obstacles)) continue;
      car.x = x;
      car.z = z;
      car.speed = 0;
      car.stuckTime = 0;
      car.stuckRef = { x, z };
      return true;
    }
  }
  car.stuckTime = 0;
  return false;
}

// 네 바퀴 높이로 y·pitch·roll, 시각용 서스펜션 스프링.
function settle(car, heightAt, dt) {
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  const rx = -Math.cos(car.yaw), rz = Math.sin(car.yaw);
  const hb = CAR.wheelBase / 2, ht = CAR.track / 2;
  const h = (a, b) => heightAt(car.x + fx * a + rx * b, car.z + fz * a + rz * b);
  const fl = h(hb, -ht), fr = h(hb, ht), bl = h(-hb, -ht), br = h(-hb, ht);
  const newY = (fl + fr + bl + br) / 4;
  car.pitch = Math.atan2((fl + fr) / 2 - (bl + br) / 2, CAR.wheelBase);
  car.roll = Math.atan2((fl + bl) / 2 - (fr + br) / 2, CAR.track);
  if (dt > 0) {
    const vy = (newY - car.y) / dt;
    car.bounceV += (-60 * car.bounce - 8 * car.bounceV) * dt - Math.max(-3, Math.min(3, vy)) * 0.02;
    car.bounce = Math.max(-0.15, Math.min(0.15, car.bounce + car.bounceV * dt));
  }
  car.y = newY;
}
