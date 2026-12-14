import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLevel, saveLevel, loadRecent, saveRecent } from './store.js';

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    _map: m,
  };
}
const throwing = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('denied'); },
};

test('loadLevel: 정수 1..5 만 인정, 그 외·예외는 3', () => {
  assert.equal(loadLevel(memStorage({ 'jgw.gate.level': '4' })), 4);
  assert.equal(loadLevel(memStorage({ 'jgw.gate.level': 'abc' })), 3);
  assert.equal(loadLevel(memStorage({ 'jgw.gate.level': '9' })), 3);
  assert.equal(loadLevel(memStorage({ 'jgw.gate.level': '0' })), 3);
  assert.equal(loadLevel(memStorage({ 'jgw.gate.level': '2.5' })), 3);
  assert.equal(loadLevel(memStorage()), 3);
  assert.equal(loadLevel(throwing), 3);
});

test('loadRecent: 문자열 배열 JSON 만 인정, 그 외·예외는 []', () => {
  assert.deepEqual(loadRecent(memStorage({ 'jgw.gate.recentStories': '["s1","s2"]' })), ['s1', 's2']);
  assert.deepEqual(loadRecent(memStorage({ 'jgw.gate.recentStories': '{bad' })), []);
  assert.deepEqual(loadRecent(memStorage({ 'jgw.gate.recentStories': '[1,2]' })), []);
  assert.deepEqual(loadRecent(memStorage()), []);
  assert.deepEqual(loadRecent(throwing), []);
});

test('saveLevel/saveRecent: 저장되고, 예외 storage 에서도 던지지 않음', () => {
  const s = memStorage();
  saveLevel(5, s);
  saveRecent(['a', 'b'], s);
  assert.equal(loadLevel(s), 5);
  assert.deepEqual(loadRecent(s), ['a', 'b']);
  assert.doesNotThrow(() => saveLevel(4, throwing));
  assert.doesNotThrow(() => saveRecent(['x'], throwing));
});
