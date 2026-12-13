// 정글 탐험 소리. 동물 울음은 실제 녹음(sounds/*.mp3, 출처는 sounds/CREDITS.md),
// 엔진·물보라·경적은 Web Audio 합성. 모두 engine/audio.js의 공유 컨텍스트와 음소거 설정을 따른다.
// AudioContext가 없으면 전부 no-op, 파일 로드 실패는 그 동물만 무음.
import { getAudioContext, isMuted } from '../../engine/audio.js';

const FILES = {
  elephant: new URL('./sounds/elephant.mp3', import.meta.url).href,
  giraffe: new URL('./sounds/giraffe.mp3', import.meta.url).href,
  zebra: new URL('./sounds/zebra.mp3', import.meta.url).href,
  lion: new URL('./sounds/lion.mp3', import.meta.url).href,
  tiger: new URL('./sounds/tiger.mp3', import.meta.url).href,
  monkey: new URL('./sounds/monkey.mp3', import.meta.url).href,
  parrot: new URL('./sounds/parrot.mp3', import.meta.url).href,
  crocodile: new URL('./sounds/crocodile.mp3', import.meta.url).href,
  hippo: new URL('./sounds/hippo.mp3', import.meta.url).href,
  flamingo: new URL('./sounds/flamingo.mp3', import.meta.url).href,
};

// 게임 안 ⓘ 오버레이에 보여줄 출처(자세한 내용은 sounds/CREDITS.md)
export const CREDITS = [
  ['코끼리', 'தகவலுழவன்', 'CC0'],
  ['기린', 'Anton Baotic, Florian Sicks, Angela S. Stoeger', 'CC BY-SA 4.0'],
  ['얼룩말', 'DiegoC472', 'CC BY-SA 4.0'],
  ['사자', 'த*உழவன்', '퍼블릭 도메인'],
  ['호랑이', 'schots', 'CC0'],
  ['원숭이(침팬지)', 'Pawel Fedurek et al.', 'CC BY 4.0'],
  ['앵무새(금강앵무)', 'Ganesh Mohan T', 'CC BY-SA 4.0'],
  ['악어(앨리게이터)', 'Borisblue', '퍼블릭 도메인'],
  ['하마', 'Zagzav12', 'CC0'],
  ['플라밍고', 'Joost van Bruggen (xeno-canto)', 'CC BY-SA 4.0'],
];

const buffers = new Map(); // speciesId → AudioBuffer (게임 재진입 시 재사용)
let loading = null;

export function loadAnimalSounds() {
  const c = getAudioContext();
  if (!c) return Promise.resolve();
  if (!loading) {
    loading = Promise.all(
      Object.entries(FILES).map(async ([id, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(res.status);
          const data = await res.arrayBuffer();
          // Safari 구버전은 콜백형만 지원 → 두 방식 모두 처리
          const buf = await new Promise((ok, fail) => {
            const p = c.decodeAudioData(data, ok, fail);
            if (p && p.then) p.then(ok, fail);
          });
          buffers.set(id, buf);
        } catch {
          // 파일이 없거나 디코딩 실패: 이 동물은 무음
        }
      }),
    );
  }
  return loading;
}

// 로드된 동물 id 목록(검증·디버그용)
export function loadedSounds() {
  return [...buffers.keys()];
}

let lastAnimal = null; // 연타 시 이전 울음 끊기
export function playAnimal(speciesId) {
  const c = getAudioContext();
  const buf = buffers.get(speciesId);
  if (!c || !buf || isMuted()) return;
  if (lastAnimal) {
    try { lastAnimal.stop(); } catch { /* 이미 끝남 */ }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = 0.9;
  src.connect(g).connect(c.destination);
  src.start();
  lastAnimal = src;
  src.onended = () => { if (lastAnimal === src) lastAnimal = null; };
}

// 엔진: 저음 톱니파 + 저역통과. setSpeed(0..1)로 피치 60→140Hz, 음소거면 볼륨 0.
export function createEngineSound() {
  const c = getAudioContext();
  if (!c) return { setSpeed() {}, silence() {}, stop() {} };
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = 60;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 400;
  const g = c.createGain();
  g.gain.value = 0;
  osc.connect(lp).connect(g).connect(c.destination);
  osc.start();
  let stopped = false;
  return {
    setSpeed(ratio) {
      if (stopped) return;
      const r = Math.max(0, Math.min(1, ratio || 0));
      const t = c.currentTime;
      osc.frequency.setTargetAtTime(60 + 80 * r, t, 0.08);
      lp.frequency.setTargetAtTime(350 + 500 * r, t, 0.08);
      g.gain.setTargetAtTime(isMuted() ? 0 : 0.035 + 0.05 * r, t, 0.1);
    },
    // 앱이 백그라운드로 가면 루프가 멈춰 setSpeed가 안 불리므로 직접 끈다
    silence() {
      if (!stopped) g.gain.setTargetAtTime(0, c.currentTime, 0.02);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      try { osc.stop(); } catch { /* 무시 */ }
      osc.disconnect();
      g.disconnect();
    },
  };
}

// 물보라: 짧은 노이즈 + 대역통과 하강
export function playSplash() {
  const c = getAudioContext();
  if (!c || isMuted()) return;
  const len = Math.floor(c.sampleRate * 0.5);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.8;
  const t = c.currentTime;
  bp.frequency.setValueAtTime(1800, t);
  bp.frequency.exponentialRampToValueAtTime(400, t + 0.45);
  const g = c.createGain();
  g.gain.value = 0.5;
  src.connect(bp).connect(g).connect(c.destination);
  src.start();
}

// 경적: 두 음 "빵빵"(사각파 두 개를 살짝 어긋나게 겹쳐 자동차 경적 느낌)
export function playHorn() {
  const c = getAudioContext();
  if (!c || isMuted()) return;
  const t0 = c.currentTime;
  for (const start of [0, 0.22]) {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t0 + start);
    g.gain.linearRampToValueAtTime(0.12, t0 + start + 0.015);
    g.gain.setValueAtTime(0.12, t0 + start + 0.15);
    g.gain.linearRampToValueAtTime(0, t0 + start + 0.18);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.connect(g).connect(c.destination);
    for (const f of [392, 494]) {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t0 + start);
      o.stop(t0 + start + 0.2);
    }
  }
}
