import test from 'node:test';
import assert from 'node:assert/strict';
import { ambienceAt, DARK_DEPTH } from './ambience.js';

test('깊이 0은 밝고 70은 어둡다', () => {
  assert.ok(ambienceAt(0).ambient > 0.8);
  assert.ok(ambienceAt(70).ambient < 0.15);
  assert.ok(DARK_DEPTH > 30 && DARK_DEPTH < 70);
});

test('ambient는 단조 감소, fogDensity는 단조 증가', () => {
  for (let d = 0; d < 90; d++) {
    const a = ambienceAt(d), b = ambienceAt(d + 1);
    assert.ok(b.ambient <= a.ambient + 1e-9, `ambient ${d}`);
    assert.ok(b.sun <= a.sun + 1e-9, `sun ${d}`);
    assert.ok(b.rays <= a.rays + 1e-9, `rays ${d}`);
    assert.ok(b.fogDensity >= a.fogDensity - 1e-9, `fog ${d}`);
  }
});

test('fog 색은 0..1 범위', () => {
  for (const d of [-5, 0, 20, 35, 50, 70, 200]) {
    for (const c of ambienceAt(d).fog) assert.ok(c >= 0 && c <= 1, `${d}`);
  }
});
