import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickHub, isDuo, dayIndex, formatDate, readLastGame, recordLastGame } from './picks.js';

const g = (id, duo = false) => ({ id, title: id, tags: duo ? ['2인 대전'] : ['퍼즐'] });
const GAMES = [g('a'), g('b'), g('c'), g('d'), g('e', true), g('f', true)];
const DAY = new Date(2026, 11, 14, 9, 0);

test('lastId 가 있으면 이어서 하기 = 그 게임, resumed', () => {
  const r = pickHub(GAMES, { lastId: 'c', date: DAY });
  assert.equal(r.cont.game.id, 'c');
  assert.equal(r.cont.resumed, true);
});

test('lastId 가 레지스트리에 없으면 jungle → 없으면 첫 게임, resumed=false', () => {
  let r = pickHub(GAMES, { lastId: 'jungle', date: DAY });
  assert.equal(r.cont.game.id, 'a');
  assert.equal(r.cont.resumed, false);
  r = pickHub([...GAMES, g('jungle')], { lastId: null, date: DAY });
  assert.equal(r.cont.game.id, 'jungle');
  assert.equal(r.cont.resumed, false);
});

test('오늘 추천·둘이서는 이어서 하기와 서로 겹치지 않고, 둘이서는 2인 게임', () => {
  for (let d = 0; d < 30; d++) {
    for (const lastId of [null, 'a', 'e', 'f']) {
      const r = pickHub(GAMES, { lastId, date: new Date(2026, 0, 1 + d) });
      assert.notEqual(r.today.id, r.cont.game.id);
      assert.ok(r.duo);
      assert.notEqual(r.duo.id, r.cont.game.id);
      assert.notEqual(r.duo.id, r.today.id);
      assert.ok(isDuo(r.duo));
    }
  }
});

test('같은 날은 시각이 달라도 같은 추천, 다음 날은 dayIndex +1', () => {
  const r1 = pickHub(GAMES, { lastId: 'a', date: new Date(2026, 11, 14, 0, 5) });
  const r2 = pickHub(GAMES, { lastId: 'a', date: new Date(2026, 11, 14, 23, 55) });
  assert.equal(r1.today.id, r2.today.id);
  assert.equal(r1.duo.id, r2.duo.id);
  assert.equal(dayIndex(new Date(2026, 11, 15)), dayIndex(new Date(2026, 11, 14)) + 1);
  assert.equal(dayIndex(new Date(2027, 0, 1)), dayIndex(new Date(2026, 11, 31)) + 1);
});

test('2인 게임이 이어서 하기/오늘 추천뿐이면 duo = null', () => {
  const games = [g('a'), g('e', true)];
  for (let d = 0; d < 5; d++) {
    const r = pickHub(games, { lastId: 'a', date: new Date(2026, 0, 1 + d) });
    assert.equal(r.duo, null);
  }
});

test('formatDate: 12월 14일 월요일', () => {
  assert.equal(formatDate(new Date(2026, 11, 14)), '12월 14일 월요일');
});

test('readLastGame/recordLastGame: 저장·읽기, 예외 storage 에서 null·무시', () => {
  const m = new Map();
  const s = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
  assert.equal(readLastGame(s), null);
  recordLastGame('tetris', s);
  assert.equal(readLastGame(s), 'tetris');
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(readLastGame(bad), null);
  assert.doesNotThrow(() => recordLastGame('a', bad));
});
