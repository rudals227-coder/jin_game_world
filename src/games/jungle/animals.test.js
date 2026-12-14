import test from 'node:test';
import assert from 'node:assert/strict';
import { T, generateIsland, heightAt, typeAt } from './island.js';
import { CAR } from './car.js';
import {
  SPECIES, SPECIES_IDS, HONK_RADIUS, AVOID_RADIUS,
  spawnAnimals, stepAnimals, pokeAnimal, honk, rideSlots,
} from './animals.js';

const DT = 1 / 60;
const ctxFor = (island, car) => ({
  car,
  heightAt: (x, z) => heightAt(island, x, z),
  typeAt: (x, z) => typeAt(island, x, z),
});
const far = () => ({ x: 5000, z: 5000, speed: 0, yaw: 0 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('species table covers the 10 animals with ride slots', () => {
  assert.equal(SPECIES_IDS.length, 10);
  for (const id of SPECIES_IDS) {
    const s = SPECIES[id];
    assert.ok(['field', 'forest', 'pond'].includes(s.habitat), id);
    assert.ok(s.actions.length >= 2, id);
    assert.ok(typeof s.react === 'string', id);
  }
  assert.equal(SPECIES.monkey.ride, 'roof');
  assert.equal(SPECIES.parrot.ride, 'cab');
  assert.equal(SPECIES.flamingo.ride, 'cargo');
  assert.ok(HONK_RADIUS === 35 && AVOID_RADIUS === 7);
});

test('all species spawn in their habitat on 100 seeds', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const isl = generateIsland(seed);
    const animals = spawnAnimals(isl, seed);
    for (const id of SPECIES_IDS) assert.ok(animals.some((a) => a.species === id), `seed ${seed} ${id}`);
    for (const a of animals) {
      const hab = SPECIES[a.species].habitat;
      const t = typeAt(isl, a.x, a.z);
      if (hab === 'field') assert.equal(t, T.FIELD, `seed ${seed} ${a.species}`);
      if (hab === 'forest') assert.equal(t, T.FOREST, `seed ${seed} ${a.species}`);
      if (hab === 'pond') assert.ok(isl.ponds.some((p) => dist(a, p) <= p.r + 8), `seed ${seed} ${a.species}`);
    }
    assert.ok(animals.some((a) => dist(a, isl.spawn) <= 40), `seed ${seed} near spawn`);
  }
});

test('react fires once per approach', () => {
  const isl = generateIsland(5);
  const animals = spawnAnimals(isl, 5);
  const a = animals.find((x) => x.species === 'elephant');
  const car = { x: a.x + SPECIES.elephant.reactRadius * 0.6, z: a.z, speed: 0, yaw: 0 };
  let n = 0;
  for (let i = 0; i < 60; i++) {
    for (const ev of stepAnimals(animals, ctxFor(isl, car), DT)) if (ev.type === 'react' && ev.animal === a) n++;
  }
  assert.equal(n, 1);
});

test('steps aside and is never run into', () => {
  const isl = generateIsland(5);
  const animals = spawnAnimals(isl, 5);
  const a = animals.find((x) => x.species === 'elephant');
  const minD = CAR.radius + SPECIES.elephant.size * 0.4;
  const car = { x: a.x, z: a.z - 10, speed: 6, yaw: 0 }; // +z로 정면 돌진
  let sawAside = false;
  for (let i = 0; i < 180; i++) {
    car.z += car.speed * DT;
    stepAnimals(animals, ctxFor(isl, car), DT);
    if (a.state === 'aside') sawAside = true;
    assert.ok(dist(a, car) >= minD - 0.01, `frame ${i} d=${dist(a, car)}`);
  }
  assert.ok(sawAside);
});

test('monkey boards, then leaves and walks home', () => {
  const isl = generateIsland(9);
  const animals = spawnAnimals(isl, 9);
  const m = animals.find((x) => x.species === 'monkey');
  const car = { x: m.x + 5, z: m.z, speed: 0, yaw: 0 };
  assert.equal(pokeAnimal(animals, m, car).ride, 'board');
  assert.equal(m.state, 'riding');
  assert.equal(rideSlots(animals).roof, m);
  const res = pokeAnimal(animals, m, car);
  assert.equal(res.ride, 'leave');
  assert.equal(m.state, 'returning');
  assert.equal(rideSlots(animals).roof, null);
  const parked = far();
  for (let t = 0; t < 60 && m.state === 'returning'; t += DT) stepAnimals(animals, ctxFor(isl, parked), DT);
  assert.equal(m.state, 'idle');
  assert.ok(Math.hypot(m.x - m.homeX, m.z - m.homeZ) < 3);
});

test('slot taken: another of the same species just plays an action', () => {
  const isl = generateIsland(9);
  const animals = spawnAnimals(isl, 9);
  const [m1, m2] = animals.filter((x) => x.species === 'monkey');
  const car = { x: m1.x, z: m1.z, speed: 0, yaw: 0 };
  pokeAnimal(animals, m1, car);
  const r = pokeAnimal(animals, m2, car);
  assert.equal(r.ride, null);
  assert.ok(SPECIES.monkey.actions.some((x) => x.name === r.action));
  assert.equal(r.sound, 'monkey');
});

test('actions vary on repeated pokes', () => {
  const isl = generateIsland(9);
  const animals = spawnAnimals(isl, 9);
  const e = animals.find((x) => x.species === 'elephant');
  const car = { x: e.x + 8, z: e.z, speed: 0, yaw: 0 };
  const seen = new Set();
  for (let i = 0; i < 4; i++) seen.add(pokeAnimal(animals, e, car).action);
  assert.ok(seen.size >= 2);
});

test('three ride slots can be filled at once', () => {
  const isl = generateIsland(9);
  const animals = spawnAnimals(isl, 9);
  const car = { x: 0, z: 0, speed: 0, yaw: 0 };
  for (const id of ['monkey', 'parrot', 'flamingo']) {
    assert.equal(pokeAnimal(animals, animals.find((x) => x.species === id), car).ride, 'board');
  }
  const s = rideSlots(animals);
  assert.ok(s.roof && s.cab && s.cargo);
});

test('honk reaches animals within radius only, not riders', () => {
  const isl = generateIsland(9);
  const animals = spawnAnimals(isl, 9);
  const car = { x: 0, z: 0, speed: 0, yaw: 0 };
  const [a, b, rider] = [animals[0], animals[1], animals.find((x) => x.species === 'parrot')];
  for (const o of animals) { o.x = 9999; o.z = 9999; }
  a.x = 30; a.z = 0;
  b.x = 40; b.z = 0;
  rider.x = 1; rider.z = 0;
  pokeAnimal(animals, rider, car);
  const hit = honk(animals, car);
  assert.ok(hit.includes(a));
  assert.ok(!hit.includes(b));
  assert.ok(!hit.includes(rider));
  const z = animals.find((x) => x.species === 'zebra');
  z.x = 10; z.z = 0;
  honk(animals, car);
  assert.equal(z.action, 'runAlongside');
});
