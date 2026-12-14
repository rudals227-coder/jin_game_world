import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from './island.js';
import { CAR, createCar, stepCar, carCircles } from './car.js';

const DT = 1 / 60;
const flat = { heightAt: () => 0, typeAt: () => T.FIELD, obstacles: [] };
const slope = (deg) => ({ heightAt: (x, z) => z * Math.tan((deg * Math.PI) / 180), typeAt: () => T.FIELD, obstacles: [] });
const coast = {
  heightAt: () => 0,
  typeAt: (x, z) => (z > 30 ? T.DEEP : z > 20 ? T.SHALLOW : T.FIELD),
  obstacles: [],
};
const GAS = { steer: 0, throttle: 1 };

function drive(world, car, seconds, input = GAS, each) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    const ev = stepCar(car, input, world, DT);
    events.push(ev);
    if (each) each(ev);
  }
  return events;
}

// 차 충돌 원들이 장애물과 겹치지 않는지
const clear = (car, o) => carCircles(car).every((c) => Math.hypot(c.x - o.x, c.z - o.z) >= o.r + c.r - 0.01);

test('reaches max speed on flat going straight', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  drive(flat, car, 4);
  assert.ok(car.speed > 0.9 * CAR.maxSpeed, `speed ${car.speed}`);
  assert.ok(Math.abs(car.yaw) < 1e-9);
  assert.ok(car.z > 20);
});

test('steering left turns left (yaw increases), more sharply at low speed', () => {
  const turnPerMeter = (speed) => {
    const car = createCar({ x: 0, z: 0, yaw: 0 });
    car.speed = speed;
    const input = { steer: 1, throttle: speed / CAR.maxSpeed };
    drive(flat, car, 0.5, input); // 핸들이 다 꺾일 때까지
    const y0 = car.yaw;
    let dist = 0, px = car.x, pz = car.z;
    drive(flat, car, 1, input, () => { dist += Math.hypot(car.x - px, car.z - pz); px = car.x; pz = car.z; });
    return (car.yaw - y0) / dist;
  };
  const slow = turnPerMeter(4), fast = turnPerMeter(13);
  assert.ok(slow > 0, `slow ${slow}`);
  assert.ok(fast > 0 && fast < slow * 0.8, `fast ${fast} slow ${slow}`);
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  drive(flat, car, 0.5, { steer: 1, throttle: 1 });
  assert.ok(car.steerAngle > 0, 'front wheels turned left');
});

test('does not rotate in place when stopped', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0.3 });
  drive(flat, car, 1, { steer: 1, throttle: 0 });
  assert.ok(Math.abs(car.yaw - 0.3) < 1e-9);
});

test('brakes hard then reverses with ▼, reverse speed is limited', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  car.speed = 10;
  drive(flat, car, 0.4, { steer: 0, throttle: -1 });
  assert.ok(car.speed < 3, `braking speed ${car.speed}`);
  drive(flat, car, 4, { steer: 0, throttle: -1 });
  assert.ok(car.speed < -3 && car.speed >= -CAR.reverseMax - 1e-9, `reverse ${car.speed}`);
  const zBefore = car.z;
  drive(flat, car, 0.5, { steer: 0, throttle: -1 });
  assert.ok(car.z < zBefore, 'moves backwards');
});

test('slower uphill, faster downhill', () => {
  const up = createCar({ x: 0, z: 0, yaw: 0 });
  drive(slope(15), up, 4);
  const down = createCar({ x: 0, z: 0, yaw: Math.PI });
  drive(slope(15), down, 4);
  const fl = createCar({ x: 0, z: 0, yaw: 0 });
  drive(flat, fl, 4);
  assert.ok(up.speed < fl.speed * 0.8, `up ${up.speed}`);
  assert.ok(down.speed > fl.speed, `down ${down.speed}`);
});

test('never enters deep water, splashes and slows in shallow', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  let splashes = 0, wet = 0;
  drive(coast, car, 10, GAS, (ev) => {
    assert.notEqual(coast.typeAt(car.x, car.z), T.DEEP);
    if (ev.splash) splashes++;
    if (coast.typeAt(car.x, car.z) === T.SHALLOW) {
      assert.ok(car.inWater);
      wet += DT;
      if (wet > 1) assert.ok(car.speed <= 0.35 * CAR.maxSpeed + 0.01, `water speed ${car.speed}`);
    }
  });
  assert.equal(splashes, 1);
});

test('reversing into the sea also stops before deep water', () => {
  const car = createCar({ x: 0, z: 25, yaw: Math.PI }); // 바다(+z)를 등지고 후진
  drive(coast, car, 10, { steer: 0, throttle: -1 }, () => assert.notEqual(coast.typeAt(car.x, car.z), T.DEEP));
});

test('driving into the sea slows gradually and never teleports back', () => {
  const beach = {
    heightAt: (x, z) => (20 - z) * 0.3,
    typeAt: (x, z) => {
      const h = (20 - z) * 0.3;
      return h < -1.2 ? T.DEEP : h < 0 ? T.SHALLOW : h < 1 ? T.BEACH : T.FIELD;
    },
    obstacles: [],
  };
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  let prev = 0, maxDrop = 0, recovered = 0;
  drive(beach, car, 12, GAS, (ev) => {
    if (ev.recovered) recovered++;
    maxDrop = Math.max(maxDrop, prev - car.speed);
    prev = car.speed;
    assert.notEqual(beach.typeAt(car.x, car.z), T.DEEP);
  });
  assert.equal(recovered, 0);
  assert.ok(maxDrop < 0.5, `speed dropped ${maxDrop.toFixed(2)} m/s in one frame`);
  assert.ok(car.speed < 0.5);
});

test('head-on hit with a trunk stops the car without overlap', () => {
  const trunk = { x: 0, z: 8, r: 0.4 };
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  let bumps = 0;
  drive({ ...flat, obstacles: [trunk] }, car, 3, GAS, (ev) => {
    assert.ok(clear(car, trunk));
    if (ev.bump) bumps++;
  });
  assert.ok(bumps > 0);
  assert.ok(car.z < 8);
});

test('glancing hit slides past the trunk and keeps most speed', () => {
  const trunk = { x: 0.9, z: 10, r: 0.4 }; // 차 오른쪽 모서리에 살짝 걸림
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  let minSpeed = Infinity;
  drive({ ...flat, obstacles: [trunk] }, car, 3, GAS, () => {
    assert.ok(clear(car, trunk));
    if (car.z > 6 && car.z < 14) minSpeed = Math.min(minSpeed, car.speed);
  });
  assert.ok(car.z > 16, `got past, z ${car.z}`);
  assert.ok(minSpeed > 5, `kept speed ${minSpeed}`);
});

test('a gap wider than the car is passable without touching', () => {
  const half = CAR.width / 2 + 0.25; // 차 폭 + 0.5m 틈
  const a = { x: -(half + 0.4), z: 10, r: 0.4 }, b = { x: half + 0.4, z: 10, r: 0.4 };
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  const events = drive({ ...flat, obstacles: [a, b] }, car, 3);
  assert.ok(events.every((e) => !e.bump), 'no bump');
  assert.ok(car.z > 20, `went through, z ${car.z}`);
});

test('car collision shape fits the brick model (about 1.9m wide, 4.3m long)', () => {
  assert.ok(CAR.width >= 1.8 && CAR.width <= 2.0, `width ${CAR.width}`);
  const cs = carCircles(createCar({ x: 0, z: 0, yaw: 0 }));
  assert.equal(cs.length, 3);
  const front = Math.max(...cs.map((c) => c.z + c.r)), back = Math.min(...cs.map((c) => c.z - c.r));
  assert.ok(front - back > 4 && front - back < 4.8, `length ${front - back}`);
});

test('recovers when wedged with throttle held', () => {
  const world = {
    ...flat,
    obstacles: [{ x: 0, z: 2.6, r: 0.6 }, { x: 1.7, z: 0, r: 0.6 }, { x: -1.7, z: 0, r: 0.6 }, { x: 0, z: -3.3, r: 0.6 }],
  };
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  const events = drive(world, car, 5);
  assert.ok(events.some((e) => e.recovered));
});

test('clamps huge dt', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  car.speed = CAR.maxSpeed;
  stepCar(car, GAS, flat, 5);
  assert.ok(Math.hypot(car.x, car.z) <= CAR.maxSpeed * 1.6 * 0.05 + 0.01);
});

test('coasts to a stop without input and tracks terrain height', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  car.speed = 10;
  drive(slope(0), car, 5, { steer: 0, throttle: 0 });
  assert.equal(car.speed, 0);
  const c2 = createCar({ x: 0, z: 0, yaw: 0 });
  drive(slope(10), c2, 1);
  assert.ok(Math.abs(c2.y - slope(10).heightAt(c2.x, c2.z)) < 0.2);
  assert.ok(c2.pitch > 0.1, `pitch ${c2.pitch}`);
});

// 개정 2: 너무 가파른 비탈(절벽)은 오를 수 없다 — 숨은 골짜기는 동굴로만 들어간다.
const cliff = { heightAt: (x, z) => (z > 10 ? (z - 10) * 3 : 0), typeAt: () => T.FIELD, obstacles: [] };
test('cannot drive up a cliff head-on', () => {
  const car = createCar({ x: 0, z: 0, yaw: 0 });
  drive(cliff, car, 6);
  assert.ok(car.y < 2, `climbed to ${car.y.toFixed(2)}`);
  assert.ok(car.z < 11.5, `z ${car.z.toFixed(2)}`);
});
test('cannot zig-zag up a cliff at a shallow angle', () => {
  for (const yaw of [0.35, -0.35, 1.2, -1.2]) {
    const car = createCar({ x: 0, z: 8, yaw });
    drive(cliff, car, 8);
    assert.ok(car.y < 2, `yaw ${yaw}: climbed to ${car.y.toFixed(2)}`);
  }
});
test('still climbs a steep but legal hill (0.8 grade)', () => {
  const hill = { heightAt: (x, z) => Math.max(0, z) * 0.8, typeAt: () => T.FIELD, obstacles: [] };
  const car = createCar({ x: 0, z: -5, yaw: 0 });
  drive(hill, car, 10);
  assert.ok(car.z > 20, `only reached z ${car.z.toFixed(1)}`);
});

// 실제 섬: 동굴로는 골짜기에 들어가고, 능선 너머로는 못 들어감
import { generateIsland, heightAt as islH, typeAt as islT, valleyFactor } from './island.js';
function driveTo(isl, car, targets, seconds) {
  const world = { heightAt: (x, z) => islH(isl, x, z), typeAt: (x, z) => islT(isl, x, z), obstacles: isl.solids };
  let ti = 0;
  for (let t = 0; t < seconds; t += DT) {
    const g = targets[ti];
    if (Math.hypot(g.x - car.x, g.z - car.z) < 4 && ti < targets.length - 1) ti++;
    let d = Math.atan2(g.x - car.x, g.z - car.z) - car.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    stepCar(car, { steer: Math.max(-1, Math.min(1, d * 2)), throttle: 1 }, world, DT);
  }
}
test('drives through the cave into the hidden valley (real islands)', () => {
  for (const seed of [13, 7932, 15851, 23770, 31689, 39608]) {
    const isl = generateIsland(seed), c = isl.cave, v = isl.valley;
    const car = createCar({ x: c.bx + c.ux * 6, z: c.bz + c.uz * 6, yaw: Math.atan2(-c.ux, -c.uz) });
    driveTo(isl, car, [{ x: c.bx, z: c.bz }, { x: c.ax, z: c.az }, { x: v.x, z: v.z }], 30);
    assert.ok(valleyFactor(isl, car.x, car.z) > 0.9, `seed ${seed}: ended at valleyFactor ${valleyFactor(isl, car.x, car.z).toFixed(2)}`);
  }
});
test('cannot get into the valley over the ridge', () => {
  for (const seed of [13, 7932, 15851]) {
    const isl = generateIsland(seed), c = isl.cave, v = isl.valley;
    for (const turn of [1.2, 2.0, -1.2, -2.0]) {
      // 동굴 반대쪽 여러 방향의 능선 밖에서 골짜기 중심을 향해 돌진
      const a = Math.atan2(c.uz, c.ux) + turn;
      const sx = v.x + Math.cos(a) * (v.r + 32), sz = v.z + Math.sin(a) * (v.r + 32);
      if (islT(isl, sx, sz) === T.DEEP) continue;
      const car = createCar({ x: sx, z: sz, yaw: Math.atan2(v.x - sx, v.z - sz) });
      driveTo(isl, car, [{ x: v.x, z: v.z }], 20);
      assert.ok(valleyFactor(isl, car.x, car.z) < 0.01, `seed ${seed} turn ${turn}: got in (y ${car.y.toFixed(1)})`);
    }
  }
});
