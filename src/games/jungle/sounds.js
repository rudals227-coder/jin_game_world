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

// 엔진: 낮고 둥근 자동차 엔진음 — 기본음(rpm/60) 삼각파 + 한 옥타브 아래 사인(묵직함) + 약한 톱니(질감),
// 얕은 떨림·부드러운 포화·낮은 저역통과. (높은 기본음·사각파·깊은 떨림·백파이어는 오토바이처럼 들려 뺌)
// 노면(흙길)·물 노이즈, 변속 시 순간 감쇠. 정글 새·벌레 소리 포함.
// update({ rpm, load, speed, water, rough }, dt), shift(), silence(), stop(). 음소거면 마스터 0.
export function createEngineSound() {
  const c = getAudioContext();
  const none = { update() {}, shift() {}, silence() {}, stop() {} };
  if (!c) return none;
  const master = c.createGain();
  master.gain.value = 0;
  master.connect(c.destination);
  const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const nodes = [];
  const loopNoise = (type, f, q) => {
    const s = c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0;
    s.connect(fl).connect(g).connect(master);
    s.start(0, Math.random() * 1.5);
    nodes.push(s);
    return { g, fl };
  };
  // 엔진 본체
  const sum = c.createGain(), am = c.createGain();
  am.gain.value = 0.85;
  const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator(), lfo = c.createOscillator();
  o1.type = 'triangle'; o2.type = 'sine'; o3.type = 'sawtooth'; lfo.type = 'sine';
  const g2 = c.createGain(), g3 = c.createGain(), lg = c.createGain();
  g2.gain.value = 0.9; g3.gain.value = 0.12; lg.gain.value = 0.12;
  o1.connect(sum); o2.connect(g2).connect(sum); o3.connect(g3).connect(sum);
  lfo.connect(lg).connect(am.gain);
  sum.connect(am);
  const sh = c.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(1.4 * (i / 511.5 - 1));
  sh.curve = curve;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.9; lp.frequency.value = 300;
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38;
  const eg = c.createGain(); eg.gain.value = 0;
  am.connect(sh).connect(lp).connect(hp).connect(eg).connect(master);
  for (const o of [o1, o2, o3, lfo]) { o.frequency.value = 30; o.start(); nodes.push(o); }
  const intake = loopNoise('bandpass', 1900, 0.7);
  const road = loopNoise('lowpass', 420, 0.7);
  const water = loopNoise('bandpass', 1400, 0.8);
  const fallLow = loopNoise('lowpass', 650, 0.5); // 폭포: 낮은 웅웅 + 쏴아
  const fallHigh = loopNoise('bandpass', 2600, 0.6);
  // 정글 벌레(고음 노이즈를 느리게 떨게)
  const bug = loopNoise('bandpass', 4800, 7);
  const bl = c.createOscillator(), blg = c.createGain();
  bl.frequency.value = 16; blg.gain.value = 0.012;
  bl.connect(blg).connect(bug.g.gain);
  bug.g.gain.value = 0.014;
  bl.start(); nodes.push(bl);

  const tone = (f, dur, vol, type, delay, f2, pan) => {
    const t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = master;
    if (pan && c.createStereoPanner) { out = c.createStereoPanner(); out.pan.value = pan; out.connect(master); }
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  };
  const burst = (f, dur, vol, type, delay) => {
    const t = c.currentTime + (delay || 0), s = c.createBufferSource();
    s.buffer = noise;
    const fl = c.createBiquadFilter(); fl.type = type || 'lowpass'; fl.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl).connect(g).connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  };
  const bird = () => {
    const pan = Math.random() * 1.6 - 0.8, r = Math.random();
    if (r < 0.45) { const f = 1800 + Math.random() * 1400, n = 2 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) tone(f, 0.09, 0.03, 'sine', i * 0.13, f * 1.45, pan); }
    else if (r < 0.75) { tone(900 + Math.random() * 300, 0.35, 0.025, 'sine', 0, 1500, pan); tone(1500, 0.3, 0.02, 'sine', 0.38, 850, pan); }
    else for (let i = 0; i < 3; i++) tone(110 + Math.random() * 20, 0.08, 0.04, 'square', i * 0.12, 90, pan);
  };

  let stopped = false, birdT = 2, t0 = 0;
  return {
    update({ rpm, load, speed, water: wet, rough, fall = 0, cave = 0 }, dt) {
      if (stopped) return;
      const t = c.currentTime;
      t0 += dt;
      master.gain.setTargetAtTime(isMuted() ? 0 : 0.8, t, 0.05);
      const f = rpm / 60, r = rpm / 6500;
      o1.frequency.setTargetAtTime(f, t, 0.03);
      o2.frequency.setTargetAtTime(f / 2, t, 0.03);
      o3.frequency.setTargetAtTime(f * 1.012, t, 0.03);
      lfo.frequency.setTargetAtTime(f / 2, t, 0.03);
      lp.frequency.setTargetAtTime(160 + load * 380 + r * 520, t, 0.08);
      eg.gain.setTargetAtTime(0.11 + load * 0.08 + r * 0.06, t, 0.1);
      intake.g.gain.setTargetAtTime(load * r * 0.012, t, 0.1);
      const mv = Math.min(1, speed / 5);
      road.g.gain.setTargetAtTime((wet ? 0 : 1) * Math.min(1, speed / 14) * (0.06 + 0.08 * rough), t, 0.1);
      water.g.gain.setTargetAtTime(wet ? mv * (0.14 + 0.1 * Math.sin(t0 * 11)) : 0, t, 0.05);
      fallLow.g.gain.setTargetAtTime(fall * fall * 0.28, t, 0.15);
      fallHigh.g.gain.setTargetAtTime(fall * fall * 0.07, t, 0.15);
      bug.g.gain.value = 0.014 * (1 - cave); // 동굴 안은 조용
      birdT -= dt;
      if (birdT < 0) { if (!isMuted() && cave < 0.5) bird(); birdT = 1.5 + Math.random() * 4; }
    },
    shift() {
      if (stopped || isMuted()) return;
      const t = c.currentTime, g = eg.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(g.value * 0.35, t + 0.05);
      g.linearRampToValueAtTime(g.value, t + 0.2);
      burst(900, 0.05, 0.05, 'bandpass');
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
