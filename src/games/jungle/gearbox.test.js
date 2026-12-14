import test from 'node:test';
import assert from 'node:assert/strict';
import { createGearbox, stepGearbox, GEAR_TOP } from './gearbox.js';

const run = (gb, speed, throttle, seconds, each) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    const ev = stepGearbox(gb, speed(t), throttle, 1 / 60);
    if (each) each(ev);
  }
};

test('shifts up through gears while accelerating, rpm stays in range', () => {
  const gb = createGearbox();
  let shifts = 0;
  run(gb, (t) => Math.min(14, t * 2.5), 1, 7, (ev) => {
    if (ev.shifted) shifts++;
    assert.ok(gb.rpm >= 800 && gb.rpm <= 7000, `rpm ${gb.rpm}`);
  });
  assert.ok(shifts >= 2, `shifts ${shifts}`);
  assert.ok(gb.gear >= 2 && gb.gear <= GEAR_TOP);
});

test('idles low when stopped, revs when gas held at standstill', () => {
  const gb = createGearbox();
  run(gb, () => 0, 0, 2);
  assert.ok(gb.rpm < 1200, `idle ${gb.rpm}`);
  run(gb, () => 0, 1, 2);
  assert.ok(gb.rpm > 2500, `rev ${gb.rpm}`);
});

test('shifts down when slowing, reverse uses first gear', () => {
  const gb = createGearbox();
  run(gb, (t) => Math.min(14, t * 3), 1, 6);
  const high = gb.gear;
  run(gb, () => 2, 0, 3);
  assert.ok(gb.gear < high);
  run(gb, () => -4, -1, 1);
  assert.equal(gb.gear, 0);
  assert.equal(gb.reverse, true);
});
