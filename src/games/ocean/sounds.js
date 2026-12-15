// 해저 탐험 소리. 돌고래·고래 울음은 실제 녹음(sounds/*.wav, 출처는 sounds/CREDITS.md),
// 나머지 생물·물속 앰비언트·프로펠러·집게·수집·소용돌이는 Web Audio 합성.
// 모두 engine/audio.js의 공유 컨텍스트와 음소거 설정을 따른다.
// AudioContext가 없으면 전부 no-op, 파일 로드 실패는 그 생물만 합성음으로 대체.
import { getAudioContext, isMuted } from '../../engine/audio.js';

const FILES = {
  dolphin: new URL('./sounds/dolphin.wav', import.meta.url).href,
  whale: new URL('./sounds/whale.wav', import.meta.url).href,
};

// 게임 안 ⓘ 오버레이에 보여줄 출처(자세한 내용은 sounds/CREDITS.md)
export const CREDITS = [
  ['돌고래', 'Felix Blume', 'CC0'],
  ['혹등고래', 'Spyrogumas', 'CC0'],
];

const buffers = new Map(); // speciesId → AudioBuffer (게임 재진입 시 재사용)
let loading = null;

export function loadCreatureSounds() {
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
          // 파일이 없거나 디코딩 실패: 합성음으로 대체
        }
      }),
    );
  }
  return loading;
}

// 로드된 생물 id 목록(검증·디버그용)
export function loadedSounds() {
  return [...buffers.keys()];
}

// ---------- 짧은 합성 소리 도우미 ----------
let noiseBuf = null;
function noise(c) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
// 사인 스윕 한 음
function tone(c, out, f, dur, vol, { type = 'sine', delay = 0, f2 = null } = {}) {
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}
// 필터 노이즈 버스트
function burst(c, out, f, dur, vol, { type = 'lowpass', delay = 0, f2 = null, q = 0.8 } = {}) {
  const t = c.currentTime + delay, s = c.createBufferSource();
  s.buffer = noise(c);
  const fl = c.createBiquadFilter();
  fl.type = type;
  fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g).connect(out);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}
// 뽀글뽀글 거품 n개
function bubbles(c, out, n, vol, base = 500) {
  for (let i = 0; i < n; i++) {
    const f = base * (0.8 + Math.random() * 0.8);
    tone(c, out, f, 0.07, vol, { delay: i * (0.05 + Math.random() * 0.05), f2: f * 2.2 });
  }
}

// 녹음 없는 생물: 종별 짧은 합성음
const SYNTH = {
  fish: (c, o) => bubbles(c, o, 6, 0.08, 700), // 우르르 흩어지는 뽀글
  turtle: (c, o) => { tone(c, o, 300, 0.25, 0.12, { f2: 140 }); burst(c, o, 600, 0.2, 0.05, { delay: 0.05 }); }, // 쏙 들어감
  dolphin: (c, o) => { for (let i = 0; i < 4; i++) tone(c, o, 1800, 0.12, 0.07, { delay: i * 0.1, f2: 3200 }); },
  crab: (c, o) => { for (let i = 0; i < 4; i++) burst(c, o, 3000, 0.04, 0.12, { type: 'bandpass', delay: i * 0.12, q: 4 }); }, // 딱딱
  seahorse: (c, o) => { tone(c, o, 900, 0.3, 0.07, { f2: 1400 }); tone(c, o, 1400, 0.25, 0.05, { delay: 0.25, f2: 1100 }); }, // 찰랑
  octopus: (c, o) => { burst(c, o, 400, 0.6, 0.18, { f2: 120 }); bubbles(c, o, 4, 0.05, 300); }, // 푸슉 먹물
  ray: (c, o) => burst(c, o, 300, 0.9, 0.12, { type: 'bandpass', f2: 900, q: 1.2 }), // 휙
  shark: (c, o) => burst(c, o, 900, 0.5, 0.12, { type: 'bandpass', f2: 200, q: 1 }), // 휙 비켜감
  jelly: (c, o) => { for (let i = 0; i < 3; i++) tone(c, o, 1200 + i * 400, 0.5, 0.05, { delay: i * 0.12 }); }, // 반짝
  angler: (c, o) => { burst(c, o, 1500, 0.08, 0.2, { type: 'bandpass', q: 2 }); tone(c, o, 160, 0.25, 0.12, { type: 'triangle', delay: 0.05, f2: 90 }); }, // 덥석
  whale: (c, o) => tone(c, o, 180, 1.6, 0.12, { f2: 320 }),
};

let lastCreature = null; // 연타 시 이전 울음 끊기
export function playCreature(speciesId) {
  const c = getAudioContext();
  if (!c || isMuted()) return;
  const buf = buffers.get(speciesId);
  if (!buf) {
    SYNTH[speciesId]?.(c, c.destination);
    return;
  }
  if (lastCreature) {
    try { lastCreature.stop(); } catch { /* 이미 끝남 */ }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = 0.8;
  src.connect(g).connect(c.destination);
  src.start();
  lastCreature = src;
  src.onended = () => { if (lastCreature === src) lastCreature = null; };
}

// 물속 앰비언트 + 프로펠러 모터음.
// update({ speed, lift, depth }, dt): speed 0..1(전후진 세기), lift 0..1(위아래 세기), depth m.
// 깊을수록 낮고 조용. 가끔 거품. 음소거면 마스터 0.
export function createSeaSound() {
  const c = getAudioContext();
  const none = { update() {}, silence() {}, stop() {} };
  if (!c) return none;
  const master = c.createGain();
  master.gain.value = 0;
  master.connect(c.destination);
  const nodes = [];
  // 웅웅 물속(저역 노이즈)
  const amb = c.createBufferSource();
  amb.buffer = noise(c);
  amb.loop = true;
  const ambLp = c.createBiquadFilter();
  ambLp.type = 'lowpass';
  ambLp.frequency.value = 380;
  const ambG = c.createGain();
  ambG.gain.value = 0.16;
  amb.connect(ambLp).connect(ambG).connect(master);
  amb.start(0, Math.random());
  nodes.push(amb);
  // 프로펠러: 낮은 삼각파 + 날개 떨림(LFO로 진폭 변조) + 물 휘젓는 노이즈
  const motor = c.createOscillator();
  motor.type = 'triangle';
  motor.frequency.value = 60;
  const mG = c.createGain();
  mG.gain.value = 0;
  const am = c.createGain();
  am.gain.value = 0.7;
  const lfo = c.createOscillator();
  lfo.frequency.value = 12;
  const lfoG = c.createGain();
  lfoG.gain.value = 0.3;
  lfo.connect(lfoG).connect(am.gain);
  const mLp = c.createBiquadFilter();
  mLp.type = 'lowpass';
  mLp.frequency.value = 500;
  motor.connect(am).connect(mLp).connect(mG).connect(master);
  motor.start();
  lfo.start();
  nodes.push(motor, lfo);
  const churn = c.createBufferSource();
  churn.buffer = noise(c);
  churn.loop = true;
  const chBp = c.createBiquadFilter();
  chBp.type = 'bandpass';
  chBp.frequency.value = 900;
  chBp.Q.value = 0.9;
  const chG = c.createGain();
  chG.gain.value = 0;
  churn.connect(chBp).connect(chG).connect(master);
  churn.start(0, Math.random());
  nodes.push(churn);

  let stopped = false, bubbleT = 2;
  return {
    update({ speed, lift, depth }, dt) {
      if (stopped) return;
      const t = c.currentTime;
      const deep = Math.min(1, Math.max(0, depth / 70));
      master.gain.setTargetAtTime(isMuted() ? 0 : 0.8, t, 0.05);
      ambLp.frequency.setTargetAtTime(380 - deep * 230, t, 0.3);
      ambG.gain.setTargetAtTime(0.16 - deep * 0.08, t, 0.3);
      const work = Math.min(1, Math.max(speed, lift * 0.7));
      motor.frequency.setTargetAtTime(55 + work * 70, t, 0.1);
      lfo.frequency.setTargetAtTime(8 + work * 22, t, 0.1);
      mG.gain.setTargetAtTime(0.03 + work * 0.1, t, 0.1);
      chG.gain.setTargetAtTime(work * 0.07, t, 0.1);
      bubbleT -= dt;
      if (bubbleT < 0) {
        if (!isMuted()) bubbles(c, master, 2 + ((Math.random() * 3) | 0), 0.03 * (1 - deep * 0.6), 400);
        bubbleT = 2 + Math.random() * 4;
      }
    },
    // 앱이 백그라운드로 가면 루프가 멈춰 update가 안 불리므로 직접 끈다
    silence() {
      if (!stopped) master.gain.setTargetAtTime(0, c.currentTime, 0.02);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      for (const n of nodes) { try { n.stop(); } catch { /* 무시 */ } }
      master.disconnect();
    },
  };
}

// 집게: extend = 팔 내려가는 윙, clack = 집게 닫힘 딸깍, tug = 박힌 것 당기는 끙
export function playClaw(kind) {
  const c = getAudioContext();
  if (!c || isMuted()) return;
  const o = c.destination;
  if (kind === 'extend') tone(c, o, 220, 0.45, 0.06, { type: 'sawtooth', f2: 140 });
  else if (kind === 'clack') { burst(c, o, 2400, 0.05, 0.25, { type: 'bandpass', q: 3 }); tone(c, o, 700, 0.06, 0.08, { type: 'square', f2: 400 }); }
  else if (kind === 'tug') { tone(c, o, 120, 0.3, 0.1, { type: 'triangle', f2: 80 }); burst(c, o, 300, 0.3, 0.08); }
}

// 수집: 띠링(새 종류면 세 음 올라가는 팡파르)
export function playCollect(isNew) {
  const c = getAudioContext();
  if (!c || isMuted()) return;
  const notes = isNew ? [784, 988, 1175, 1568] : [988, 1319];
  notes.forEach((f, i) => tone(c, c.destination, f, 0.25, 0.09, { type: 'triangle', delay: i * 0.09 }));
}

// 소용돌이: 휘이잉 도는 노이즈 + 거품
export function playVortex() {
  const c = getAudioContext();
  if (!c || isMuted()) return;
  burst(c, c.destination, 200, 1.6, 0.2, { type: 'bandpass', f2: 1600, q: 1.5 });
  burst(c, c.destination, 1200, 1.4, 0.06, { type: 'bandpass', delay: 0.2, f2: 300, q: 2 });
  bubbles(c, c.destination, 10, 0.06, 450);
}
