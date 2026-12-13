// 정글 탐험 — 진이 블록 차로 3D 정글 섬을 돌아다니며 동물을 만나는 탐험 게임.
// 게임 계약: mount(container) → unmount(). three.js는 이 모듈이 동적 import되므로 이 게임에서만 로드된다.
import * as THREE from 'three';
import { createMuteButton } from '../../engine/audio.js';

export function mount(container) {
  const screen = el('div', 'game-screen');
  const topbar = el('div', 'game-topbar');
  const stage = el('div', 'game-stage');
  const hint = el('div', 'game-hint');
  topbar.append(button('← 허브', () => (location.hash = '#/')), spacer(), createMuteButton());
  hint.textContent = '조이스틱으로 운전 · 동물을 톡! · 빵빵으로 친구 부르기';
  screen.append(topbar, stage, hint);
  container.appendChild(screen);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  stage.appendChild(renderer.domElement);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fd8f7');
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
  camera.position.set(0, 8, 14);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight('#ffffff', '#6a8f4a', 1.2));
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshStandardMaterial({ color: '#8cc152' })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const resize = () => {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return function unmount() {
    cancelAnimationFrame(raf);
    ro.disconnect();
    disposeScene(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    screen.remove();
  };
}

// 씬의 모든 geometry/material/texture 해제.
export function disposeScene(root) {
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
