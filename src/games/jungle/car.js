// 진이 블록 차 — 아케이드식 물리(자전거 모델 조향). 순수 모델(three.js 모름).
// yaw 전방 = (sin yaw, cos yaw) (x,z). 왼쪽 핸들(steer>0)이면 yaw 증가.
// 입력: { steer: -1..1 (왼쪽 +), throttle: -1..1 (▲ +, ▼ 브레이크/후진 -) }
import { T, CLIMB_LIMIT } from './island.js';

export const CAR = {
  maxSpeed: 14,
  reverseMax: 6,
  accel: 8,
  brake: 22, // ▼로 전진 중 제동
  coastDrag: 2.5, // 입력 없을 때 감속
  maxSteer: 0.55, // 앞바퀴 최대 각(rad)
  steerSpeed: 6, // 핸들 따라가는 빠르기(1/s)
  width: 1.9, // 바퀴 포함 폭(carBricks 12.5스터드)
  radius: 2.0, // 동물이 차 중심에서 유지하는 거리(충돌 판정은 carCircles)
  wheelRadius: 0.47, // 사진 비율(carBricks WHEEL.radius 7.3플레이트)
  wheelBase: 1.95, // 13스터드
  track: 1.56, // 10.4스터드
};

// 몸 길이를 따라 놓은 충돌 원 3개(차 원점=앞뒤 축 중간, 차체는 뒤 -2.5m ~ 앞 +1.85m)
const BODY = [-1.6, -0.35, 0.9];
const BODY_R = CAR.width / 2;

const WATER_BRAKE = 12; // m/s², 물·해안 제동
const LOOKAHEAD = 22; // m, 내리막 최고속 22m/s에서도 멈출 수 있는 거리
const MAX_DT = 0.05;
const WATER_CAP = 0.35;
const STUCK_TIME = 2.0;
const STUCK_DIST = 0.3;

const wrap = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};

export function createCar(spawn) {
  return {
    x: spawn.x,
    z: spawn.z,
    y: 0,
    yaw: spawn.yaw,
    speed: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
    bounce: 0,
    bounceV: 0,
    stuckTime: 0,
    stuckRef: { x: spawn.x, z: spawn.z },
    inWater: false,
    atShore: false,
    _touch: new Set(), // 지난 프레임에 닿아 있던 장애물
    _cliff: false,
    _init: false,
  };
}

export function carCircles(car, x = car.x, z = car.z, yaw = car.yaw) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  return BODY.map((o) => ({ x: x + fx * o, z: z + fz * o, r: BODY_R }));
}

const isWater = (t) => t === T.SHALLOW || t === T.POND;

function overlaps(x, z, yaw, obstacles) {
  return carCircles(null, x, z, yaw).some((c) => obstacles.some((o) => Math.hypot(c.x - o.x, c.z - o.z) < o.r + c.r));
}

export function stepCar(car, input, world, dt) {
  dt = Math.min(dt, MAX_DT);
  const ev = { bump: false, splash: false, recovered: false };
  const { heightAt, typeAt, obstacles } = world;
  const throttle = Math.max(-1, Math.min(1, input.throttle || 0));
  const steer = Math.max(-1, Math.min(1, input.steer || 0));

  if (!car._init) {
    settle(car, heightAt, 0);
    car._init = true;
  }

  // 핸들: 속도가 빠를수록 덜 꺾임, 부드럽게 따라감
  const sp = Math.abs(car.speed);
  const targetSteer = (steer * CAR.maxSteer) / (1 + sp * 0.06);
  car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, CAR.steerSpeed * dt);
  car.yaw = wrap(car.yaw + (Math.tan(car.steerAngle) * car.speed * dt) / CAR.wheelBase);

  // 경사(진행 방향 기준)
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  const dir = car.speed < -0.01 || (car.speed <= 0.01 && throttle < 0) ? -1 : 1;
  const grade = heightAt(car.x + fx * dir, car.z + fz * dir) - heightAt(car.x, car.z);
  const slopeFactor = Math.min(1.6, Math.max(0.25, 1 - grade * 1.5));

  // 바다: 진행 방향의 깊은 물까지 거리로 제동 가능한 속도 제한(보이지 않는 벽 방지)
  const deepDist = distToDeep(car, fx * dir, fz * dir, typeAt);
  car.atShore = deepDist < 1.5;
  let limit = Infinity, limitDecel = 0;
  if (deepDist < Infinity) {
    limit = Math.sqrt(2 * WATER_BRAKE * Math.max(0, deepDist - 1));
    limitDecel = WATER_BRAKE;
  }
  if (car.inWater) {
    limit = Math.min(limit, CAR.maxSpeed * WATER_CAP);
    limitDecel = WATER_BRAKE;
  }

  // 속도
  const prevSpeed = car.speed;
  if (throttle > 0) {
    if (car.speed < 0) car.speed = Math.min(0, car.speed + CAR.brake * dt);
    else {
      const target = throttle * CAR.maxSpeed * slopeFactor;
      if (car.speed < target) car.speed = Math.min(target, car.speed + CAR.accel * slopeFactor * dt);
      else car.speed = Math.max(target, car.speed - CAR.coastDrag * dt);
    }
  } else if (throttle < 0) {
    if (car.speed > 0) car.speed = Math.max(0, car.speed - CAR.brake * dt);
    else {
      const target = throttle * CAR.reverseMax * Math.min(1, slopeFactor);
      if (car.speed > target) car.speed = Math.max(target, car.speed - CAR.accel * 0.7 * dt);
      else car.speed = Math.min(target, car.speed + CAR.coastDrag * dt);
    }
  } else {
    const f = CAR.coastDrag * dt;
    car.speed = Math.abs(car.speed) < f ? 0 : car.speed - Math.sign(car.speed) * f;
  }
  if (Math.abs(car.speed) > limit) {
    // 제한을 넘으면 가속 무시, 지난 속도에서 제동만
    const s = Math.sign(car.speed);
    car.speed = s * Math.max(limit, Math.min(Math.abs(car.speed), Math.abs(prevSpeed) - limitDecel * dt));
  }

  // 이동 (깊은 물은 진입 불가 — 위 제한으로 보통 미리 멈춤)
  let nx = car.x + fx * car.speed * dt;
  let nz = car.z + fz * car.speed * dt;
  if (typeAt(nx, nz) === T.DEEP) {
    car.speed = 0;
    nx = car.x;
    nz = car.z;
  }
  // 절벽: 너무 가파른 곳은 오르막 성분을 지움(등고선 방향으로만 미끄러짐) — 비스듬히 지그재그로도 못 오름
  const gx = (heightAt(nx + 0.5, nz) - heightAt(nx - 0.5, nz)), gz = (heightAt(nx, nz + 0.5) - heightAt(nx, nz - 0.5));
  const gm = Math.hypot(gx, gz);
  let onCliff = false;
  if (gm > CLIMB_LIMIT) {
    const ux = gx / gm, uz = gz / gm; // 오르막 방향
    const up = (nx - car.x) * ux + (nz - car.z) * uz;
    if (up > 0) {
      nx -= ux * up;
      nz -= uz * up;
      onCliff = true;
      const head = Math.max(0, (fx * ux + fz * uz) * (Math.sign(car.speed) || 1));
      if (!car._cliff) {
        car.speed *= 1 - 0.85 * head * head;
        if (head > 0.5) ev.bump = true;
      } else {
        const f = head * 12 * dt;
        car.speed = Math.abs(car.speed) < f ? 0 : car.speed - Math.sign(car.speed) * f;
      }
    }
  }
  car._cliff = onCliff;
  const wasInWater = car.inWater;
  car.inWater = isWater(typeAt(nx, nz));
  if (car.inWater && !wasInWater) ev.splash = true;

  // 장애물(줄기·바위): 몸 원 3개를 밀어내고, 정면도에 비례해 감속 → 비스듬하면 미끄러져 지나감
  const mv = Math.sign(car.speed) || 1;
  const touching = new Set();
  for (let pass = 0; pass < 2; pass++) {
    for (const c of carCircles(null, nx, nz, car.yaw)) {
      for (const o of obstacles) {
        const dx = c.x - o.x, dz = c.z - o.z;
        const d = Math.hypot(dx, dz);
        const min = o.r + c.r;
        if (d >= min) continue;
        const ux = d > 1e-6 ? dx / d : -fx * mv, uz = d > 1e-6 ? dz / d : -fz * mv;
        const push = min - d;
        nx += ux * push;
        nz += uz * push;
        // 진행 방향이 장애물 쪽으로 향한 정도(0 = 스침, 1 = 정면)
        const head = Math.max(0, -(fx * ux + fz * uz) * mv);
        if (pass === 0 && !touching.has(o)) {
          touching.add(o);
          if (!car._touch.has(o)) {
            // 새로 부딪힘: 정면일수록 크게 감속(충격)
            car.speed *= 1 - 0.85 * head * head;
            if (head > 0.5) ev.bump = true;
          } else {
            // 붙어서 미끄러지는 중: 마찰만
            const f = head * 12 * dt;
            car.speed = Math.abs(car.speed) < f ? 0 : car.speed - Math.sign(car.speed) * f;
          }
        }
      }
    }
  }
  car._touch = touching;
  const moved = Math.hypot(nx - car.x, nz - car.z);
  car.x = nx;
  car.z = nz;
  car.wheelSpin += (car.speed * dt) / CAR.wheelRadius;

  // 끼임 복구(가속을 누르는데 2초 넘게 거의 못 움직일 때만, 해안에선 안 함)
  if (Math.abs(throttle) > 0.5 && !car.atShore) {
    if (Math.hypot(car.x - car.stuckRef.x, car.z - car.stuckRef.z) > STUCK_DIST) {
      car.stuckRef = { x: car.x, z: car.z };
      car.stuckTime = 0;
    } else if (moved < 0.05) {
      car.stuckTime += dt;
    }
    if (car.stuckTime >= STUCK_TIME && recover(car, world)) ev.recovered = true;
  } else {
    car.stuckRef = { x: car.x, z: car.z };
    car.stuckTime = 0;
  }

  settle(car, heightAt, dt);
  return ev;
}

// 진행 방향(dx,dz 단위벡터)으로 0.5m 간격, 최대 LOOKAHEAD m까지 살펴 깊은 물까지의 거리(없으면 Infinity)
function distToDeep(car, dx, dz, typeAt) {
  for (let d = 0.5; d <= LOOKAHEAD; d += 0.5) {
    if (typeAt(car.x + dx * d, car.z + dz * d) === T.DEEP) return d;
  }
  return Infinity;
}

function recover(car, { typeAt, obstacles }) {
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  for (const dist of [3, 2, 4]) {
    for (const side of [0, 0.6, -0.6, 1.2, -1.2, Math.PI]) {
      const a = Math.atan2(-fx, -fz) + side; // 뒤쪽 방향 ± 각도
      const x = car.x + Math.sin(a) * dist, z = car.z + Math.cos(a) * dist;
      if (typeAt(x, z) === T.DEEP || overlaps(x, z, car.yaw, obstacles)) continue;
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
