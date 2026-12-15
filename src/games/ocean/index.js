// 해저 탐험 — 진이 블록 잠수함(SUB86)으로 매번 새로 생기는 바닷속을 탐험하며 집게로 보물을 캐는 게임.
// 게임 계약: mount(container) → unmount(). three.js는 이 모듈이 동적 import되므로 이 게임에서만 로드된다.
// 모델(순수): seabed / sub / claw / vortex / creatures / collection / ambience / subBricks. 뷰: world.js / models/*. 이 파일은 입력·카메라·루프 연결.
import * as THREE from 'three';
import { createLoop } from '../../engine/loop.js';
import { createMuteButton, resumeAudio } from '../../engine/audio.js';
import { generateSeabed } from './seabed.js';
import { buildWorld } from './world.js';
import { createQualityMonitor } from '../jungle/quality.js';

const PIXEL_STEPS = [2, 1.5, 1.25, 1];

export function mount(container) {
  // ---------- DOM ----------
  const screen = el('div', 'game-screen');
  const topbar = el('div', 'game-topbar');
  const stage = el('div', 'game-stage');
  const hint = el('div', 'game-hint');
  topbar.append(button('← 허브', () => (location.hash = '#/')), spacer(), createMuteButton());
  hint.textContent = '십자로 방향·위아래 · ▲▼ 앞뒤 · 🦀 집게로 보물 캐기 · 💡 라이트';
  screen.append(topbar, stage, hint);
  container.appendChild(screen);

  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  let pixelStep = PIXEL_STEPS.findIndex((p) => p <= Math.min(window.devicePixelRatio || 1, 2));
  if (pixelStep < 0) pixelStep = PIXEL_STEPS.length - 1;
  renderer.setPixelRatio(PIXEL_STEPS[pixelStep]);
  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  stage.prepend(canvas);

  const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  const sea = generateSeabed(seed);
  const world = buildWorld(sea, renderer);
  const scene = world.scene;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
  const quality = createQualityMonitor();
  const unlock = () => resumeAudio();
  canvas.addEventListener('pointerdown', unlock);

  // ---------- 크기 ----------
  const resize = () => {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  // ---------- 루프 ----------
  let time = 0;
  const debug = { camAt: null }; // 개발용(헤드리스 스크립트)
  const update = (rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    time += dt;
    const s = debug.camAt ?? sea.spawn;
    camera.position.set(s.x + Math.sin(time * 0.1) * 10, s.y + 2, s.z + Math.cos(time * 0.1) * 10);
    camera.lookAt(s.x, s.y, s.z);
    world.update(camera.position, dt, false);
    renderer.render(scene, camera);
    if (quality.sample(rawDt) && pixelStep < PIXEL_STEPS.length - 1) {
      pixelStep++;
      renderer.setPixelRatio(PIXEL_STEPS[pixelStep]);
      resize();
    }
  };
  const loop = createLoop(update);
  loop.start();

  // 개발용 디버그 훅(헤드리스 캡처 스크립트가 조작)
  if (import.meta.env?.DEV) window.__ocean = { sea, camera, world, debug, frame: update };

  return function unmount() {
    loop.stop();
    ro.disconnect();
    canvas.removeEventListener('pointerdown', unlock);
    disposeScene(scene);
    world.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    if (window.__ocean) delete window.__ocean;
    screen.remove();
  };
}

// 씬의 모든 geometry/material/texture 해제(정글 index.js의 disposeScene과 같은 내용 — 정글 모듈 전체를 끌어오지 않으려고 따로 둠).
function disposeScene(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
      m.dispose();
    }
  });
}

function el(tag, cls) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
}
function button(label, onClick) {
  const b = el('button');
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}
function spacer() {
  return el('div', 'spacer');
}
