import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, SPECIES_IDS, AVOID_R, ACT_TIME, spawnCreatures, stepCreatures, pokeCreature } from './creatures.js';
import { generateSeabed, floorAt, zoneAt, inSecret, SURFACE_Y } from './seabed.js';

const sea = generateSeabed(1);
const DT = 1 / 60;
const farSub = () => ({ x: 0, y: -5, z: 0, yaw: 0 });

test('종별 개수와 구역이 맞다', () => {
  const list = spawnCreatures(sea, 1);
  assert.equal(SPECIES_IDS.length, 11);
  for (const id of SPECIES_IDS) {
    const mine = list.filter((c) => c.species === id);
    assert.equal(mine.length, SPECIES[id].count, id);
    for (const c of mine) {
      assert.equal(zoneAt(sea, c.x, c.z), SPECIES[id].zone, `${id} zone`);
      assert.ok(!inSecret(sea, c.x, c.z));
      assert.ok(c.y > floorAt(sea, c.x, c.z) && c.y < SURFACE_Y - 1, `${id} y`);
    }
  }
  assert.equal(new Set(list.map((c) => c.uid)).size, list.length);
});

test('60초 동안 맵 안·바닥 위·수면 아래에 머문다', () => {
  const list = spawnCreatures(sea, 2);
  const sub = farSub();
  for (let i = 0; i < 60 * 60; i++) {
    stepCreatures(list, { sub, sea }, DT);
    if (i % 10) continue;
    for (const c of list) {
      assert.ok(Math.abs(c.x) < 195 && Math.abs(c.z) < 195, `${c.species} map`);
      assert.ok(c.y >= floorAt(sea, c.x, c.z) + 0.3 - 1e-6, `${c.species} floor`);
      assert.ok(c.y <= SURFACE_Y - 1 + 1e-6, `${c.species} surface`);
    }
  }
});

test('잠수함이 다가가면 비켜선다', () => {
  const list = spawnCreatures(sea, 3);
  const t = list.find((c) => c.species === 'turtle');
  const sub = { x: t.x + 2, y: t.y, z: t.z, yaw: 0 };
  for (let i = 0; i < 60; i++) stepCreatures(list, { sub, sea }, DT);
  assert.ok(Math.hypot(t.x - sub.x, t.y - sub.y, t.z - sub.z) >= 3.5);
  assert.ok(AVOID_R >= 3.5);
});

test('돌고래는 따라온다', () => {
  const list = spawnCreatures(sea, 4);
  const d = list.find((c) => c.species === 'dolphin');
  const sub = { x: d.x + 20, y: Math.min(d.y, -3), z: d.z, yaw: Math.PI / 2 };
  for (let i = 0; i < 600; i++) {
    sub.x += 3 * DT;
    stepCreatures(list, { sub, sea }, DT);
  }
  assert.ok(Math.hypot(d.x - sub.x, d.z - sub.z) < 12);
});

test('상어는 잠수함 3m 안으로 들어오지 않는다', () => {
  const list = spawnCreatures(sea, 5);
  const s = list.find((c) => c.species === 'shark');
  const sub = { x: s.x, y: s.y, z: s.z + 6, yaw: 0 };
  for (let i = 0; i < 60 * 30; i++) {
    stepCreatures(list, { sub, sea }, DT);
    assert.ok(Math.hypot(s.x - sub.x, s.y - sub.y, s.z - sub.z) >= 3);
  }
});

test('톡하면 종별 행동, 1.6초 후 idle', () => {
  const ACTIONS = { fish: 'scatter', turtle: 'hide', dolphin: 'flip', crab: 'claws', seahorse: 'curl', octopus: 'ink', ray: 'soar', shark: 'swerve', jelly: 'glow', angler: 'chomp', whale: 'sing' };
  const list = spawnCreatures(sea, 6);
  const sub = farSub();
  for (const id of SPECIES_IDS) {
    const c = list.find((q) => q.species === id);
    const r = pokeCreature(c);
    assert.equal(r.action, ACTIONS[id]);
    assert.equal(r.sound, id);
    assert.equal(c.state, 'act');
    assert.equal(c.action, ACTIONS[id]);
  }
  for (let i = 0; i < Math.ceil((ACT_TIME + 0.05) / DT); i++) stepCreatures(list, { sub, sea }, DT);
  for (const c of list) assert.notEqual(c.state, 'act');
});
