// 해저 탐험 수집품 — 도감 칸(KINDS), 바닷속에 놓이는 물건(PICKUPS), 도감 누적·저장. 순수 모델(three 모름).
// 저장은 localStorage(`jgw.ocean.collection`). 접근 실패·깨진 값이면 빈 도감. storage 인자로 테스트용 가짜 저장소 주입.

export const KINDS = [
  { id: 'shell', name: '조개껍데기', emoji: '🐚', zone: 'shallow' },
  { id: 'pearl', name: '진주', emoji: '🦪', zone: 'shallow' },
  { id: 'starfish', name: '불가사리', emoji: '⭐', zone: 'shallow' },
  { id: 'conch', name: '소라', emoji: '🐌', zone: 'shallow' },
  { id: 'pebble', name: '예쁜 돌', emoji: '🪨', zone: 'shallow' },
  { id: 'coral', name: '산호 조각', emoji: '🪸', zone: 'mid' },
  { id: 'seaglass', name: '바다유리', emoji: '🧊', zone: 'mid' },
  { id: 'anchor', name: '오래된 닻', emoji: '⚓', zone: 'mid' },
  { id: 'bottle', name: '병 속 편지', emoji: '📜', zone: 'mid' },
  { id: 'coin', name: '금화', emoji: '🪙', zone: 'deep' },
  { id: 'gem', name: '보석', emoji: '💎', zone: 'deep' },
  { id: 'crystal', name: '빛나는 크리스털', emoji: '🔮', zone: 'deep' },
  { id: 'crown', name: '황금 왕관', emoji: '👑', zone: 'deep' },
  { id: 'vase', name: '고대 항아리', emoji: '🏺', zone: 'deep' },
];

const P = (zone, yields, opts = {}) => ({ zone, yields, stuck: 0, glow: false, needsLight: false, ...opts });

// 바닷속 물건 종류 → 집으면 도감에 들어가는 것(yields). stuck: 뽑힐 때까지 눌러야 하는 횟수.
export const PICKUPS = {
  shell: P('shallow', ['shell']),
  clam: P('shallow', ['pearl']),
  starfish: P('shallow', ['starfish']),
  conch: P('shallow', ['conch']),
  pebble: P('shallow', ['pebble']),
  coral: P('mid', ['coral']),
  seaglass: P('mid', ['seaglass']),
  anchor: P('mid', ['anchor']),
  bottle: P('mid', ['bottle']),
  chest: P('deep', ['coin', 'coin', 'coin', 'gem', 'gem'], { stuck: 3, needsLight: true }),
  crystal: P('deep', ['crystal'], { stuck: 2, glow: true }),
  crown: P('deep', ['crown'], { needsLight: true }),
  vase: P('deep', ['vase'], { needsLight: true }),
};

const KEY = 'jgw.ocean.collection';
const ls = (s) => s ?? globalThis.localStorage; // 접근 자체가 예외일 수 있어 try 안에서 호출

export function emptyCollection() {
  const col = {};
  for (const k of KINDS) col[k.id] = 0;
  return col;
}

export function loadCollection(storage) {
  const col = emptyCollection();
  try {
    const v = JSON.parse(ls(storage).getItem(KEY));
    if (!v || typeof v !== 'object' || Array.isArray(v)) return col;
    for (const id in col) {
      const n = v[id];
      if (Number.isInteger(n) && n >= 0) col[id] = n;
    }
    return col;
  } catch {
    return emptyCollection();
  }
}

export function saveCollection(col, storage) {
  try { ls(storage).setItem(KEY, JSON.stringify(col)); } catch { /* 저장 불가 무시 */ }
}

export function addFinds(col, kindIds) {
  const next = { ...col };
  const newKinds = [];
  for (const id of kindIds) {
    if (!(id in next)) continue;
    if (next[id] === 0 && !newKinds.includes(id)) newKinds.push(id);
    next[id] += 1;
  }
  return { col: next, newKinds };
}

export function totalCount(col) {
  return Object.values(col).reduce((a, b) => a + b, 0);
}

export function foundKinds(col) {
  return Object.values(col).filter((n) => n > 0).length;
}
