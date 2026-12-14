// 허브 고르기 규칙 (순수 모듈, DOM 모름) + 마지막 게임 기록.
//   cont : 이어서 하기 — 마지막으로 연 게임(없으면 정글 탐험, 그것도 없으면 첫 게임)
//   today: 오늘 해 볼까? — 날짜로 정해지는 추천(하루 동안 같음), cont 제외, 혼자 하는 게임 우선
//   duo  : 둘이서 같이 — 2인 게임('2인 대전' 태그) 중 날짜로, cont·today 제외(없으면 null)

export const LAST_GAME_KEY = 'jgw.lastGame';
export const DEFAULT_CONTINUE_ID = 'jungle';
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function isDuo(game) {
  return (game.tags || []).includes('2인 대전');
}

// 로컬 날짜 기준 일 번호 (같은 날이면 같은 값, 다음 날은 +1)
export function dayIndex(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

export function pickHub(games, { lastId, date }) {
  const byId = (id) => games.find((g) => g.id === id);
  const last = lastId ? byId(lastId) : null;
  const contGame = last || byId(DEFAULT_CONTINUE_ID) || games[0];
  const day = dayIndex(date);

  // 오늘 추천은 혼자 하는 게임 우선 (2인 게임은 '둘이서 같이' 몫으로 남김)
  const others = games.filter((g) => g !== contGame);
  const solo = others.filter((g) => !isDuo(g));
  const todayPool = solo.length ? solo : others;
  const today = todayPool.length ? todayPool[day % todayPool.length] : contGame;

  const duoPool = games.filter((g) => isDuo(g) && g !== contGame && g !== today);
  const duo = duoPool.length ? duoPool[day % duoPool.length] : null;

  return { cont: { game: contGame, resumed: !!last }, today, duo };
}

export function formatDate(date) {
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}요일`;
}

const ls = (s) => s ?? globalThis.localStorage; // 접근 자체가 예외일 수 있어 try 안에서 호출

export function readLastGame(storage) {
  try {
    return ls(storage).getItem(LAST_GAME_KEY) || null;
  } catch {
    return null;
  }
}

export function recordLastGame(id, storage) {
  try { ls(storage).setItem(LAST_GAME_KEY, id); } catch { /* 저장 불가 무시 */ }
}
