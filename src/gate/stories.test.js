import { test } from 'node:test';
import assert from 'node:assert/strict';
import { josa, TEMPLATES, THINGS, makeStory, pushRecent } from './stories.js';

function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const byId = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

test('josa: 받침 유무로 조사 선택', () => {
  assert.equal(josa('사탕', '을/를'), '사탕을');
  assert.equal(josa('바나나', '을/를'), '바나나를');
  assert.equal(josa('레고 블록', '을/를'), '레고 블록을');
  assert.equal(josa('진이', '이/가'), '진이가');
  assert.equal(josa('원숭이', '은/는'), '원숭이는');
  assert.equal(josa('딸기', '와/과'), '딸기와');
  assert.equal(josa('구슬', '와/과'), '구슬과');
});

test('TEMPLATES: 20~25개, 상황 5종 각 4~5개, id 중복 없음', () => {
  assert.ok(TEMPLATES.length >= 20 && TEMPLATES.length <= 25, `총 ${TEMPLATES.length}`);
  const counts = {};
  for (const t of TEMPLATES) counts[t.situation] = (counts[t.situation] || 0) + 1;
  assert.deepEqual(Object.keys(counts).sort(), ['diff', 'groups', 'join', 'more', 'takeaway']);
  for (const [s, n] of Object.entries(counts)) assert.ok(n >= 4 && n <= 5, `${s}: ${n}`);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  assert.ok(THINGS.length >= 15 && THINGS.length <= 20, `물건 ${THINGS.length}`);
});

test('makeStory L4/L5 x 500회: 자리표시자 없음, 문장 속 숫자로 계산하면 정답', () => {
  for (const L of [4, 5]) {
    const rng = rngFrom(L);
    for (let i = 0; i < 500; i++) {
      const s = makeStory(L, rng, []);
      assert.ok(!/[{}]/.test(s.text), s.text);
      assert.ok(Number.isInteger(s.answer) && s.answer >= 0, s.text);
      const nums = (s.text.match(/\d+/g) || []).map(Number);
      assert.equal(nums.length, 2, s.text);
      assert.ok(nums.every((n) => n <= 99) && s.answer <= 99, `이야기 숫자는 두 자리까지: ${s.text}`);
      const op = byId[s.templateId].op;
      const want =
        op === 'add' ? nums[0] + nums[1] : op === 'mul' ? nums[0] * nums[1] : Math.abs(nums[0] - nums[1]);
      assert.equal(s.answer, want, s.text);
      if (byId[s.templateId].situation === 'takeaway') assert.ok(nums[0] >= nums[1], s.text);
    }
  }
});

test('makeStory 30회 연속: 연속 10개 안에 같은 문장 틀 없음', () => {
  const rng = rngFrom(7);
  let recent = [];
  const ids = [];
  for (let i = 0; i < 30; i++) {
    const s = makeStory(5, rng, recent);
    ids.push(s.templateId);
    recent = pushRecent(recent, s.templateId);
  }
  for (let i = 0; i + 10 <= ids.length; i++) {
    assert.equal(new Set(ids.slice(i, i + 10)).size, 10, ids.slice(i, i + 10).join(','));
  }
});

test('pushRecent: 최대 10개 유지, 원본 불변', () => {
  const orig = ['a'];
  const next = pushRecent(orig, 'b');
  assert.deepEqual(orig, ['a']);
  assert.deepEqual(next, ['a', 'b']);
  let r = [];
  for (let i = 0; i < 15; i++) r = pushRecent(r, 's' + i);
  assert.equal(r.length, 10);
  assert.equal(r[9], 's14');
});

test('3단계 이하에서는 묶음(groups) 틀이 나오지 않음', () => {
  const rng = rngFrom(9);
  for (let i = 0; i < 300; i++) {
    const s = makeStory(3, rng, []);
    assert.notEqual(byId[s.templateId].situation, 'groups');
  }
});
