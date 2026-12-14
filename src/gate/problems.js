// 관문 한 판(5문제) 생성·채점·단계 조절 (순수 모듈, DOM 모름).
// Problem = { kind, label, parts, text, answer, input, templateId? }
//   parts: 화면 토큰 배열, '?' 가 답 자리. 예) ['?', '+', '27', '=', '35'], ['46', '+', '9', '?', '53']
//   text : 이야기 문제 문장 (parts 는 null)
//   input: 'pad'(숫자패드) | 'compare'(< = > 버튼)
import { pickPair, pickAddTerms, randInt } from './numbers.js';
import { makeStory, pushRecent } from './stories.js';

export const LEVEL_MIN = 1;
export const LEVEL_MAX = 5;
export const START_LEVEL = 3;
export const ROUND_SIZE = 5;
const MAX_STORIES = 2;
const MINUS = '−'; // U+2212

export const KIND_LABEL = {
  add: '덧셈',
  sub: '뺄셈',
  blank: '빈칸',
  compare: '크기 비교',
  story: '이야기',
};

export function kindsForLevel(level) {
  const kinds = ['add', 'sub'];
  if (level >= 2) kinds.push('blank');
  if (level >= 3) kinds.push('compare');
  if (level >= 4) kinds.push('story');
  return kinds;
}

const mk = (kind, parts, answer, extra = {}) => ({
  kind,
  label: KIND_LABEL[kind],
  parts,
  text: null,
  answer,
  input: kind === 'compare' ? 'compare' : 'pad',
  ...extra,
});

function makeAdd(level, rng) {
  const terms = pickAddTerms(level, rng);
  const parts = [];
  terms.forEach((n, i) => {
    if (i) parts.push('+');
    parts.push(String(n));
  });
  parts.push('=', '?');
  return mk('add', parts, terms.reduce((s, n) => s + n, 0));
}

function makeSub(level, rng) {
  const [a, b] = pickPair(level, rng);
  return mk('sub', [String(a + b), MINUS, String(b), '=', '?'], a);
}

function makeBlank(level, rng) {
  const [a, b] = pickPair(level, rng);
  const first = rng() < 0.5;
  if (rng() < 0.5) {
    // a + b = s, a 또는 b 가 빈칸
    const parts = first ? ['?', '+', String(b)] : [String(a), '+', '?'];
    return mk('blank', [...parts, '=', String(a + b)], first ? a : b);
  }
  // (a+b) − b = a, (a+b) 또는 b 가 빈칸
  const parts = first ? ['?', MINUS, String(b)] : [String(a + b), MINUS, '?'];
  return mk('blank', [...parts, '=', String(a)], first ? a + b : b);
}

function makeCompare(level, rng) {
  const [a, b] = pickPair(level, rng);
  const add = rng() < 0.5;
  const left = add ? [String(a), '+', String(b)] : [String(a + b), MINUS, String(b)];
  const value = add ? a + b : a;
  let right = value;
  if (rng() >= 1 / 3) {
    const d = randInt(1, 9, rng) * (rng() < 0.5 ? -1 : 1);
    right = Math.max(0, value + d);
  }
  const answer = value < right ? '<' : value > right ? '>' : '=';
  return mk('compare', [...left, '?', String(right)], answer);
}

const MAKERS = { add: makeAdd, sub: makeSub, blank: makeBlank, compare: makeCompare };

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function makeRound(level, rng, recentStories = []) {
  const pool = kindsForLevel(level);
  const kinds = ['add', 'sub'];
  while (kinds.length < ROUND_SIZE) {
    const k = pool[Math.floor(rng() * pool.length)];
    if (k === 'story' && kinds.filter((x) => x === 'story').length >= MAX_STORIES) continue;
    kinds.push(k);
  }
  let recent = [...recentStories];
  const problems = kinds.map((k) => {
    if (k !== 'story') return MAKERS[k](level, rng);
    const s = makeStory(level, rng, recent);
    recent = pushRecent(recent, s.templateId);
    return { ...mk('story', null, s.answer, { templateId: s.templateId }), text: s.text };
  });
  return { problems: shuffle(problems, rng), recentStories: recent };
}

export function checkAnswer(problem, input) {
  if (problem.input === 'compare') return input === problem.answer;
  return input !== '' && Number(input) === problem.answer;
}

export function nextLevel(level, wrongCount) {
  let next = level;
  if (wrongCount === 0) next = level + 1;
  else if (wrongCount >= 3) next = level - 1;
  return Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, next));
}
