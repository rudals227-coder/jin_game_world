import test from 'node:test';
import assert from 'node:assert/strict';
import { STUD, PLATE, PALETTE, CAR_BRICKS, WHEELS, WHEEL, RIDE_ANCHORS } from './carBricks.js';

test('units', () => {
  assert.equal(STUD, 0.15);
  assert.equal(PLATE, 0.064);
});

test('every brick has a palette color and positive size', () => {
  assert.ok(CAR_BRICKS.length > 60);
  for (const b of CAR_BRICKS) {
    assert.ok(b.color in PALETTE, `unknown color ${b.color}`);
    assert.ok(b.w > 0 && b.h > 0 && b.d > 0, JSON.stringify(b));
  }
});

test('proportions match the photos', () => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const b of CAR_BRICKS) {
    x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.w);
    z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z + b.d);
  }
  const len = z1 - z0, bodyW = x1 - x0;
  assert.ok(len >= 24 && len <= 30, `length ${len}`);
  assert.ok(bodyW >= 7 && bodyW <= 9, `body width ${bodyW}`);
  const overall = 2 * (Math.max(...WHEELS.map((w) => Math.abs(w.x))) + WHEEL.width / 2);
  assert.ok(overall >= 11 && overall <= 13.5, `overall width ${overall}`);
});

test('signature colors are present', () => {
  const used = new Set(CAR_BRICKS.map((b) => b.color));
  for (const c of ['lime', 'transLightBlue', 'transBlack', 'white', 'orange', 'red', 'yellow', 'darkGray', 'transRed', 'tan']) {
    assert.ok(used.has(c), c);
  }
});

test('only the left rear wheel has a black rim', () => {
  assert.equal(WHEELS.length, 4);
  for (const w of WHEELS) {
    const expected = w.side === 'L' && w.axle === 'rear' ? 'black' : 'gray';
    assert.equal(w.rim, expected, `${w.side} ${w.axle}`);
    assert.equal(Math.sign(w.x), w.side === 'L' ? 1 : -1); // 왼쪽 = +x
  }
});

test('ride anchors: roof above cargo floor, cab in front of roof', () => {
  assert.ok(RIDE_ANCHORS.roof.y > RIDE_ANCHORS.cargo.y);
  assert.ok(RIDE_ANCHORS.cab.z > RIDE_ANCHORS.roof.z);
});
