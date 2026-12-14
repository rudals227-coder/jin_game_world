import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickPair, pickAddTerms } from './numbers.js';
import { makeRound, kindsForLevel, checkAnswer, nextLevel, ROUND_SIZE } from './problems.js';

// 시드 고정 난수 (mulberry32)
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

const inRange = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

test('pickPair: 단계별 숫자 범위 규칙 (각 500회)', () => {
  const rng = rngFrom(1);
  for (let i = 0; i < 500; i++) {
    let [a, b] = pickPair(1, rng);
    assert.ok(inRange(a, 1, 9) && inRange(b, 1, 9), `L1 ${a},${b}`);
    [a, b] = pickPair(2, rng);
    assert.ok(inRange(a, 10, 99) && inRange(b, 1, 9), `L2 ${a},${b}`);
    assert.ok((a % 10) + b <= 9, `L2 받아올림 없음 ${a},${b}`);
    [a, b] = pickPair(3, rng);
    assert.ok(inRange(a, 10, 89) && inRange(b, 10, 89), `L3 ${a},${b}`);
    assert.ok((a % 10) + (b % 10) >= 10, `L3 받아올림 ${a},${b}`);
    assert.ok(a + b <= 99, `L3 합 ≤ 99 ${a},${b}`);
    [a, b] = pickPair(4, rng);
    assert.ok(inRange(a, 10, 99) && inRange(b, 10, 99), `L4 ${a},${b}`);
    assert.ok((a % 10) + (b % 10) >= 10, `L4 일의 자리 받아올림 ${a},${b}`);
    assert.ok(a + b >= 100, `L4 합 ≥ 100 (십의 자리도 받아올림) ${a},${b}`);
    [a, b] = pickPair(5, rng);
    assert.ok(inRange(a, 100, 899) && inRange(b, 10, 99), `L5 ${a},${b}`);
    assert.ok((a % 10) + (b % 10) >= 10, `L5 받아올림 ${a},${b}`);
  }
});

test('pickAddTerms(4)는 세 항: 10..99, 1..9, 1..9', () => {
  const rng = rngFrom(2);
  for (let i = 0; i < 200; i++) {
    const t = pickAddTerms(4, rng);
    assert.equal(t.length, 3);
    assert.ok(inRange(t[0], 10, 99) && inRange(t[1], 1, 9) && inRange(t[2], 1, 9));
  }
  assert.equal(pickAddTerms(3, rng).length, 2);
});

// parts 식을 계산: '?' 를 답으로 바꾸고 '=' 양쪽을 비교 (compare 는 좌변 값 vs 우변)
function evalSide(tokens) {
  let v = Number(tokens[0]);
  for (let i = 1; i < tokens.length; i += 2) {
    const n = Number(tokens[i + 1]);
    v = tokens[i] === '+' ? v + n : v - n;
  }
  return v;
}

function verify(p) {
  if (p.kind === 'story') {
    assert.ok(typeof p.text === 'string' && p.text.length > 0);
    assert.equal(p.parts, null);
    assert.ok(Number.isInteger(p.answer) && p.answer >= 0);
    return;
  }
  if (p.kind === 'compare') {
    const qi = p.parts.indexOf('?');
    const left = evalSide(p.parts.slice(0, qi));
    const right = evalSide(p.parts.slice(qi + 1));
    const want = left < right ? '<' : left > right ? '>' : '=';
    assert.equal(p.answer, want, p.parts.join(' '));
    assert.ok(right >= 0);
    return;
  }
  assert.ok(Number.isInteger(p.answer) && p.answer >= 0, `답 ≥ 0: ${p.parts.join(' ')}`);
  const filled = p.parts.map((t) => (t === '?' ? String(p.answer) : t));
  const eq = filled.indexOf('=');
  assert.equal(evalSide(filled.slice(0, eq)), evalSide(filled.slice(eq + 1)), filled.join(' '));
  for (const t of filled) if (/^\d+$/.test(t)) assert.ok(Number(t) >= 0);
}

test('makeRound 모든 단계 x 200회: 5문제, 덧셈·뺄셈 포함, 유형은 단계 허용 범위, 답 검증', () => {
  for (let L = 1; L <= 5; L++) {
    const rng = rngFrom(100 + L);
    let recent = [];
    for (let i = 0; i < 200; i++) {
      const r = makeRound(L, rng, recent);
      recent = r.recentStories;
      const ps = r.problems;
      assert.equal(ps.length, ROUND_SIZE);
      assert.ok(ps.some((p) => p.kind === 'add'), 'add 포함');
      assert.ok(ps.some((p) => p.kind === 'sub'), 'sub 포함');
      assert.ok(ps.filter((p) => p.kind === 'story').length <= 2, 'story ≤ 2');
      const allowed = kindsForLevel(L);
      for (const p of ps) {
        assert.ok(allowed.includes(p.kind), `L${L} ${p.kind}`);
        assert.equal(p.input, p.kind === 'compare' ? 'compare' : 'pad');
        assert.ok(typeof p.label === 'string' && p.label.length > 0);
        verify(p);
      }
    }
  }
});

test('kindsForLevel: 단계가 오를수록 유형 추가', () => {
  assert.deepEqual(kindsForLevel(1), ['add', 'sub']);
  assert.ok(kindsForLevel(2).includes('blank') && !kindsForLevel(2).includes('compare'));
  assert.ok(kindsForLevel(3).includes('compare'));
  assert.ok(!kindsForLevel(3).includes('story'));
  assert.ok(kindsForLevel(4).includes('story') && kindsForLevel(5).includes('story'));
});

test('makeRound: 이야기 문제는 templateId 를 recentStories 에 기록', () => {
  const rng = rngFrom(55);
  let recent = [];
  let seen = 0;
  for (let i = 0; i < 100; i++) {
    const r = makeRound(5, rng, recent);
    const stories = r.problems.filter((p) => p.kind === 'story');
    seen += stories.length;
    for (const s of stories) assert.ok(r.recentStories.includes(s.templateId));
    recent = r.recentStories;
  }
  assert.ok(seen > 0, '이야기 문제가 한 번은 나와야 함');
});

test('nextLevel: 0회 틀림 +1, 3회 이상 −1, 1..5 범위', () => {
  assert.equal(nextLevel(3, 0), 4);
  assert.equal(nextLevel(3, 3), 2);
  assert.equal(nextLevel(3, 2), 3);
  assert.equal(nextLevel(5, 0), 5);
  assert.equal(nextLevel(1, 5), 1);
});

test('checkAnswer: 숫자 답과 비교 기호 답', () => {
  assert.equal(checkAnswer({ input: 'pad', answer: 35 }, '35'), true);
  assert.equal(checkAnswer({ input: 'pad', answer: 35 }, '36'), false);
  assert.equal(checkAnswer({ input: 'compare', answer: '>' }, '>'), true);
  assert.equal(checkAnswer({ input: 'compare', answer: '>' }, '<'), false);
});
