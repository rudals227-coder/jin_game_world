// 관문 이야기(문장제) 문제 생성 (순수 모듈, DOM 모름).
// 문장 틀(상황 5가지 × 4개) + 바꿔 끼우는 말(물건·인물·동작) + 단계별 숫자.
// 최근에 쓴 문장 틀은 다시 고르지 않는다(recent, 최대 10개).
// 틀 자리표시자: {who} {who2} {thing} {act} {a} {b}, 조사는 {thing:을/를} 처럼.
//   {a}·{b} 는 문장에 나오는 두 수. 계산: add a+b / sub |a−b| (takeaway·diff 는 a가 큰 수) / mul a×b
import { pickPair, randInt } from './numbers.js';

export const THINGS = [
  '사탕', '딸기', '레고 블록', '공룡 스티커', '구슬', '바나나', '사과', '쿠키',
  '도토리', '조개껍데기', '색연필', '풍선', '귤', '젤리', '단추', '블루베리',
];
export const WHO = ['진이', '아빠', '엄마', '친구', '원숭이', '코끼리', '앵무새', '거북이', '토끼'];
const ACTS = ['나눠 주었어요', '잃어버렸어요', '동생에게 주었어요'];

export const TEMPLATES = [
  // 합치기 (+)
  { id: 'join1', situation: 'join', op: 'add', minLevel: 1, text: '{who:은/는} {thing:을/를} {a}개, {who2:은/는} {b}개 가지고 있어요. 모두 몇 개일까요?' },
  { id: 'join2', situation: 'join', op: 'add', minLevel: 1, text: '바구니에 {thing:이/가} {a}개, 상자에 {b}개 있어요. {thing:은/는} 모두 몇 개일까요?' },
  { id: 'join3', situation: 'join', op: 'add', minLevel: 1, text: '{who:이/가} 아침에 {thing:을/를} {a}개, 저녁에 {b}개 모았어요. 모두 몇 개 모았을까요?' },
  { id: 'join4', situation: 'join', op: 'add', minLevel: 1, text: '{who:와/과} {who2:이/가} {thing:을/를} 모았어요. {who:은/는} {a}개, {who2:은/는} {b}개예요. 둘이 합쳐 몇 개일까요?' },
  // 더 생기기 (+)
  { id: 'more1', situation: 'more', op: 'add', minLevel: 1, text: '{thing:이/가} {a}개 있었는데 {b}개를 더 받았어요. 이제 몇 개일까요?' },
  { id: 'more2', situation: 'more', op: 'add', minLevel: 1, text: '{who:은/는} {thing:을/를} {a}개 가지고 있었어요. {who2:이/가} {b}개를 더 주었어요. 이제 몇 개일까요?' },
  { id: 'more3', situation: 'more', op: 'add', minLevel: 1, text: '상자에 {thing:이/가} {a}개 들어 있었는데 {b}개를 더 넣었어요. 상자에는 몇 개가 있을까요?' },
  { id: 'more4', situation: 'more', op: 'add', minLevel: 1, text: '{who:이/가} 어제 {thing:을/를} {a}개 샀고, 오늘 {b}개를 더 샀어요. 모두 몇 개일까요?' },
  // 덜어내기 (−)
  { id: 'take1', situation: 'takeaway', op: 'sub', minLevel: 1, text: '{thing} {a}개 중에서 {b}개를 {act}. 남은 건 몇 개일까요?' },
  { id: 'take2', situation: 'takeaway', op: 'sub', minLevel: 1, text: '{who:은/는} {thing:을/를} {a}개 가지고 있었어요. 그중 {b}개를 {who2}에게 주었어요. 몇 개가 남았을까요?' },
  { id: 'take3', situation: 'takeaway', op: 'sub', minLevel: 1, text: '상자에 {thing:이/가} {a}개 있었어요. {who:이/가} {b}개를 꺼냈어요. 상자에 몇 개가 남았을까요?' },
  { id: 'take4', situation: 'takeaway', op: 'sub', minLevel: 1, text: '{who:이/가} {thing} {a}개를 가지고 있다가 {b}개를 {act}. 이제 몇 개일까요?' },
  // 차이 (−)
  { id: 'diff1', situation: 'diff', op: 'sub', minLevel: 1, text: '{who:은/는} {thing:을/를} {a}개, {who2:은/는} {b}개 가지고 있어요. {who:이/가} 몇 개 더 많을까요?' },
  { id: 'diff2', situation: 'diff', op: 'sub', minLevel: 1, text: '{thing:이/가} 빨간 상자에 {a}개, 파란 상자에 {b}개 있어요. 빨간 상자에 몇 개 더 많을까요?' },
  { id: 'diff3', situation: 'diff', op: 'sub', minLevel: 1, text: '{who:은/는} {thing:을/를} {a}개 모았고, {who2:은/는} {b}개 모았어요. {who2:은/는} 몇 개를 더 모아야 {who:와/과} 같아질까요?' },
  { id: 'diff4', situation: 'diff', op: 'sub', minLevel: 1, text: '{who:이/가} {thing:을/를} {a}개 세었는데 {who2:은/는} {b}개만 세었어요. 둘의 차이는 몇 개일까요?' },
  // 묶음 (× 맛보기, 4단계부터)
  { id: 'grp1', situation: 'groups', op: 'mul', minLevel: 4, text: '{thing:이/가} 한 접시에 {a}개씩, {b}접시 있어요. 모두 몇 개일까요?' },
  { id: 'grp2', situation: 'groups', op: 'mul', minLevel: 4, text: '{who:은/는} {thing:을/를} {a}개씩 {b}봉지에 담았어요. 모두 몇 개일까요?' },
  { id: 'grp3', situation: 'groups', op: 'mul', minLevel: 4, text: '{thing:이/가} {a}개씩 든 상자가 {b}상자 있어요. 모두 몇 개일까요?' },
  { id: 'grp4', situation: 'groups', op: 'mul', minLevel: 4, text: '친구 {b}명에게 {thing:을/를} {a}개씩 나눠 주려고 해요. 모두 몇 개가 필요할까요?' },
];

// 받침 유무로 조사 선택. 한글이 아닌 끝 글자는 받침 없음으로 본다.
export function josa(word, pair) {
  const code = word.charCodeAt(word.length - 1);
  const hangul = code >= 0xac00 && code <= 0xd7a3;
  const batchim = hangul && (code - 0xac00) % 28 !== 0;
  // 을/를·이/가·은/는 은 받침형이 앞, 와/과 는 받침형이 뒤
  const [x, y] = pair.split('/');
  const [withB, withoutB] = pair === '와/과' ? [y, x] : [x, y];
  return word + (batchim ? withB : withoutB);
}

export function pushRecent(recent, id, max = 10) {
  const next = [...recent, id];
  return next.slice(Math.max(0, next.length - max));
}

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

export function makeStory(level, rng, recent = []) {
  const usable = TEMPLATES.filter((t) => t.minLevel <= level);
  let cands = usable.filter((t) => !recent.includes(t.id));
  if (!cands.length) cands = usable;
  const tpl = pick(cands, rng);

  // 이야기 숫자는 두 자리까지 (세 자리 사탕은 어색하므로 최대 4단계 범위)
  let a, b, answer;
  if (tpl.op === 'mul') {
    a = randInt(2, 5, rng);
    b = randInt(2, 5, rng);
    answer = a * b;
  } else {
    const [x, y] = pickPair(Math.min(level, 4), rng);
    if (tpl.op === 'add') { a = x; b = y; answer = x + y; }
    else { a = x + y; b = y; answer = x; } // 큰 수 먼저
  }

  const who = pick(WHO, rng);
  let who2 = pick(WHO, rng);
  while (who2 === who) who2 = pick(WHO, rng);
  const vars = { who, who2, thing: pick(THINGS, rng), act: pick(ACTS, rng), a: String(a), b: String(b) };
  const text = tpl.text.replace(/\{(\w+)(?::([^}]+))?\}/g, (_, key, pair) =>
    pair ? josa(vars[key], pair) : vars[key]
  );
  return { text, answer, templateId: tpl.id };
}
