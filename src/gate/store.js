// 관문 단계·최근 이야기 틀 저장 (localStorage). 접근 실패나 깨진 값이면 기본값.
// storage 를 인자로 받아 테스트에서 가짜 저장소를 넣을 수 있다.
import { START_LEVEL, LEVEL_MIN, LEVEL_MAX } from './problems.js';

const LEVEL_KEY = 'jgw.gate.level';
const RECENT_KEY = 'jgw.gate.recentStories';
const ls = (s) => s ?? globalThis.localStorage; // 접근 자체가 예외일 수 있어 try 안에서 호출

export function loadLevel(storage) {
  try {
    const raw = ls(storage).getItem(LEVEL_KEY);
    if (raw === null || !/^\d+$/.test(raw)) return START_LEVEL;
    const n = Number(raw);
    return n >= LEVEL_MIN && n <= LEVEL_MAX ? n : START_LEVEL;
  } catch {
    return START_LEVEL;
  }
}

export function saveLevel(level, storage) {
  try { ls(storage).setItem(LEVEL_KEY, String(level)); } catch { /* 저장 불가 무시 */ }
}

export function loadRecent(storage) {
  try {
    const v = JSON.parse(ls(storage).getItem(RECENT_KEY));
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : [];
  } catch {
    return [];
  }
}

export function saveRecent(list, storage) {
  try { ls(storage).setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* 저장 불가 무시 */ }
}
