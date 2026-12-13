import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from './island.js';
import { CAR, stickToYaw, createCar, stepCar } from './car.js';

const DT = 1 / 60;
const flat = { heightAt: () => 0, typeAt: () => T.FIELD, obstacles: [] };
const slope = (deg) => ({ heightAt: (x, z) => z * Math.tan((deg * Math.PI) / 180), typeAt: () => T.FIELD, obstacles: [] });
const coast = {
  heightAt: () => 0,
  typeAt: (x, z) => (z > 30 ? T.DEEP : z > 20 ? T.SHALLOW : T.FIELD),
  obstacles: [],
};

function drive(world, car, seconds, input = { targetYaw: car.yaw, throttle: 1 }, each) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    const ev = stepCar(car, input, world, DT);
    events.push(ev);
    if (each) each(ev);
  }
  return events;
}

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('stickToYaw maps stick to world yaw relative to camera', () => {
  assert.ok(near(stickToYaw({ x: 0, y: 1 }, 0), 0));
  assert.ok(near(stickToYaw({ x: 1, y: 0 }, 0), -Math.PI / 2));
  assert.ok(near(Math.abs(stickToYaw({ x: 0, y: -1 }, 0)), Math.PI));
  assert.ok(near(stickToYaw({ x: 0, y: 1 }, 1.2), 1.2));
  assert.equal(stickToYaw({ x: 0.05, y: 0.05 }, 0), null);
});

test('reaches max speed on flat', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  drive(flat, car, 3);
  assert.ok(car.speed > 0.9 * CAR.maxSpeed, `speed ${car.speed}`);
});

test('slower uphill, faster downhill', () => {
  const f = createCar({ x: 0, z: 0, yaw: 0 });
  drive(flat, f, 3);
  const up = createCar({ x: 0, z: 0, yaw: 0 });
  drive(slope(20), up, 3);
  const down = createCar({ x: 0, z: 0, yaw: Math.PI });
  drive(slope(20), down, 3);
  assert.ok(up.speed < f.speed, `up ${up.speed} flat ${f.speed}`);
  assert.ok(down.speed > f.speed, `down ${down.speed} flat ${f.speed}`);
});

test('never enters deep water, splashes and slows in shallow', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  let splashes = 0, wet = 0;
  drive(coast, car, 10, undefined, (ev) => {
    assert.notEqual(coast.typeAt(car.x, car.z), T.DEEP);
    if (ev.splash) splashes++;
    if (coast.typeAt(car.x, car.z) === T.SHALLOW) {
      assert.ok(car.inWater);
      wet += DT;
      // 물에 들어가면 1초 안에 부드럽게 상한(35%)까지 감속
      if (wet > 1) assert.ok(car.speed <= 0.35 * CAR.maxSpeed + 0.01, `water speed ${car.speed}`);
    }
  });
  assert.equal(splashes, 1);
});

test('soft bump on tree', () => {
  const world = { ...flat, obstacles: [{ x: 0, z: 6, r: 1 }] };
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  let bumps = 0;
  drive(world, car, 2, undefined, (ev) => {
    assert.ok(Math.hypot(car.x, car.z - 6) >= 1 + CAR.radius - 0.01);
    if (ev.bump) bumps++;
  });
  assert.ok(bumps > 0);
});

test('recovers when stuck', () => {
  const world = {
    ...flat,
    obstacles: [{ x: 0, z: 3.2, r: 1 }, { x: 2.6, z: 1.5, r: 1 }, { x: -2.6, z: 1.5, r: 1 }],
  };
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  const events = drive(world, car, 2);
  assert.ok(events.some((e) => e.recovered));
});

test('clamps huge dt', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  car.speed = CAR.maxSpeed;
  stepCar(car, { targetYaw: 0, throttle: 1 }, flat, 5);
  assert.ok(Math.hypot(car.x, car.z) <= CAR.maxSpeed * 1.6 * 0.05 + 0.01);
});

test('turns toward target at turnRate', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  drive(flat, car, 1, { targetYaw: 2.5, throttle: 1 });
  assert.ok(Math.abs(car.yaw - CAR.turnRate) < 0.05, `yaw ${car.yaw}`);
});

test('coasts to a stop without input and tracks terrain height', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  car.speed = 10;
  drive(slope(0), car, 4, { targetYaw: null, throttle: 0 });
  assert.equal(car.speed, 0);
  const c2 = createCar({ x: 0, z: 0, yaw: 0 });
  drive(slope(10), c2, 1);
  assert.ok(Math.abs(c2.y - slope(10).heightAt(c2.x, c2.z)) < 0.2);
  assert.ok(c2.pitch > 0.1, `pitch ${c2.pitch}`); // 오르막에서 앞이 들림
});

// 리뷰 Important #1: 바다 쪽으로 계속 밀면 보이지 않는 벽에 '쾅' 멈추고 끼임 복구로 순간이동을 반복하던 문제
test('driving into the sea slows gradually and never teleports back', () => {
  const beach = {
    heightAt: (x, z) => (20 - z) * 0.3, // 내리막 해변: z=20 수면, z=24 깊은 물
    typeAt: (x, z) => {
      const h = (20 - z) * 0.3;
      return h < -1.2 ? T.DEEP : h < 0 ? T.SHALLOW : h < 1 ? T.BEACH : T.FIELD;
    },
    obstacles: [],
  };
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  let prev = 0, maxDrop = 0, recovered = 0;
  drive(beach, car, 12, { targetYaw: 0, throttle: 1 }, (ev) => {
    if (ev.recovered) recovered++;
    maxDrop = Math.max(maxDrop, prev - car.speed);
    prev = car.speed;
    assert.notEqual(beach.typeAt(car.x, car.z), T.DEEP);
  });
  assert.equal(recovered, 0, 'no stuck-recovery jumps at the shore');
  assert.ok(maxDrop < 0.5, `speed dropped ${maxDrop.toFixed(2)} m/s in one frame`);
  assert.ok(car.speed < 0.5, `comes to rest, speed ${car.speed}`);
});
