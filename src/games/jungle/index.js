// 정글 탐험 — 진이 블록 차로 매번 새로 생기는 3D 정글 섬을 돌아다니며 동물을 만나는 탐험 게임.
// 게임 계약: mount(container) → unmount(). three.js는 이 모듈이 동적 import되므로 이 게임에서만 로드된다.
// 모델(순수): island.js / car.js / animals.js / carBricks.js. 뷰: world.js / models/*. 이 파일은 입력·카메라·루프 연결.
import * as THREE from 'three';
import { createLoop } from '../../engine/loop.js';
import { createMuteButton, resumeAudio } from '../../engine/audio.js';
import { generateIsland, heightAt, typeAt } from './island.js';
import { CAR, stickToYaw, createCar, stepCar } from './car.js';
import { loadAnimalSounds, playAnimal, createEngineSound, playSplash, playHorn, CREDITS } from './sounds.js';
import { spawnAnimals, stepAnimals, pokeAnimal, honk } from './animals.js';
import { buildWorld } from './world.js';
import { buildCar, updateCarModel } from './models/car.js';
import { buildAnimal, animateAnimal } from './models/animals.js';
import { disposeBrickCache } from './models/brick.js';
import { createQualityMonitor } from './quality.js';

const CAM_DIST = 9;
const CAM_HEIGHT = 4.5;
const DRAG_PX = 8;
const TAP_MS = 300;
const ORBIT_RETURN_DELAY = 2;
const ANIMAL_VIEW_DIST = 180;
const PIXEL_STEPS = [2, 1.5, 1.25, 1];
const BOARD_TIME = 0.6;

export function mount(container) {
  // ---------- DOM ----------
  const screen = el('div', 'game-screen');
  const topbar = el('div', 'game-topbar');
  const stage = el('div', 'game-stage');
  const hint = el('div', 'game-hint');
  const credits = el('div', 'jungle-credits');
  credits.hidden = true;
  credits.innerHTML = '<h3>동물 소리 출처</h3><p>Wikimedia Commons 녹음을 잘라 다듬어 사용했어요.</p>';
  const list = el('ul');
  for (const [name, who, lic] of CREDITS) {
    const li = el('li');
    li.textContent = name + ' — ' + who + ' (' + lic + ')';
    list.appendChild(li);
  }
  credits.appendChild(list);
  credits.appendChild(button('닫기', () => (credits.hidden = true)));
  const info = button('ⓘ', () => (credits.hidden = !credits.hidden));
  info.setAttribute('aria-label', '소리 출처');
  topbar.append(button('← 허브', () => (location.hash = '#/')), spacer(), info, createMuteButton());
  hint.textContent = '조이스틱으로 운전 · 동물을 톡! · 빵빵으로 친구 부르기';
  screen.append(topbar, stage, hint);
  container.appendChild(screen);

  const joy = el('div', 'jungle-joystick');
  const knob = el('div', 'jungle-knob');
  joy.appendChild(knob);
  const horn = el('button', 'jungle-horn');
  horn.textContent = '빵빵';
  horn.setAttribute('aria-label', '경적');
  stage.append(joy, horn, credits);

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
  const island = generateIsland(seed);
  const world = buildWorld(island, renderer);
  const scene = world.scene;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2500);

  const terrain = {
    heightAt: (x, z) => heightAt(island, x, z),
    typeAt: (x, z) => typeAt(island, x, z),
    obstacles: [...island.trees, ...island.rocks],
  };

  const car = createCar(island.spawn);
  const carModel = buildCar();
  scene.add(carModel.group);

  const animals = spawnAnimals(island, seed);
  const models = new Map();
  for (const a of animals) {
    const m = buildAnimal(a.species);
    models.set(a.uid, m);
    scene.add(m.group);
  }
  const boarding = new Map(); // uid → {t, from: Vector3(anchor local)}

  const particles = createParticles(scene);
  const fx = {
    spawnWater: (pos, dir) => particles.burst(pos, dir, 4, '#bfe8ff', 7, 0.9),
    spawnBubbles: (pos) => particles.burst(new THREE.Vector3(pos.x, 0.1, pos.z), new THREE.Vector3(0, 1, 0), 3, '#e8f8ff', 1.2, 1.2),
  };

  // ---------- 소리 ----------
  loadAnimalSounds();
  const engine = createEngineSound();
  const quality = createQualityMonitor();
  const onVisibility = () => {
    if (document.hidden) engine.silence();
    else quality.reset(); // 복귀 직후 프레임은 품질 판단에서 제외
  };
  document.addEventListener('visibilitychange', onVisibility);

  // ---------- 입력 상태 ----------
  const debug = { stick: null, latched: false }; // 개발용(헤드리스 캡처 스크립트가 stick 주입)
  const input = { stick: { x: 0, y: 0 }, latchedYaw: 0, joyId: null, keys: new Set(), keyLatched: false };
  const cam = { yaw: island.spawn.yaw, orbitYaw: 0, orbitPitch: 0, sinceDrag: 99 };
  const pointers = new Map(); // 캔버스 포인터: id → {x0,y0,x,y,t0,drag}
  // 제스처마다 재개 시도: iOS는 앱 전환·전화 등으로 컨텍스트가 다시 suspended/interrupted 될 수 있음
  const unlock = () => resumeAudio();

  const viewYaw = () => cam.yaw + cam.orbitYaw;

  // 조이스틱
  const JOY_R = 60;
  const setKnob = () => { knob.style.transform = `translate(${input.stick.x * JOY_R}px, ${-input.stick.y * JOY_R}px)`; };
  const joyMove = (e) => {
    const r = joy.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / JOY_R;
    let dy = -(e.clientY - (r.top + r.height / 2)) / JOY_R;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    input.stick.x = dx;
    input.stick.y = dy;
    setKnob();
  };
  const onJoyDown = (e) => {
    e.preventDefault();
    unlock();
    if (input.joyId !== null) return;
    input.joyId = e.pointerId;
    input.latchedYaw = viewYaw(); // 누르는 순간의 카메라 방향 고정
    joy.setPointerCapture?.(e.pointerId);
    joyMove(e);
  };
  const onJoyMove = (e) => { if (e.pointerId === input.joyId) joyMove(e); };
  const onJoyUp = (e) => {
    if (e.pointerId !== input.joyId) return;
    input.joyId = null;
    input.stick.x = input.stick.y = 0;
    setKnob();
  };
  joy.addEventListener('pointerdown', onJoyDown);
  joy.addEventListener('pointermove', onJoyMove);
  joy.addEventListener('pointerup', onJoyUp);
  joy.addEventListener('pointercancel', onJoyUp);

  // 경적
  const doHonk = () => {
    unlock();
    playHorn();
    honk(animals, car);
    horn.classList.add('on');
    setTimeout(() => horn.classList.remove('on'), 150);
  };
  const onHornDown = (e) => { e.preventDefault(); doHonk(); };
  horn.addEventListener('pointerdown', onHornDown);

  // 캔버스: 드래그 = 카메라 둘러보기, 짧은 탭 = 동물 터치
  const onCanvasDown = (e) => {
    unlock();
    pointers.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), drag: false });
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onCanvasMove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (!p.drag && Math.hypot(p.x - p.x0, p.y - p.y0) > DRAG_PX) p.drag = true;
    if (p.drag) {
      cam.orbitYaw -= dx * 0.006;
      cam.orbitPitch = Math.max(-0.35, Math.min(0.9, cam.orbitPitch + dy * 0.004));
      cam.sinceDrag = 0;
    }
  };
  const onCanvasUp = (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (!p || e.type === 'pointercancel') return;
    if (!p.drag && performance.now() - p.t0 < TAP_MS) tapAt(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerdown', onCanvasDown);
  canvas.addEventListener('pointermove', onCanvasMove);
  canvas.addEventListener('pointerup', onCanvasUp);
  canvas.addEventListener('pointercancel', onCanvasUp);

  // 키보드(PC)
  const KEYMAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  const onKeyDown = (e) => {
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) doHonk(); return; }
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    unlock();
    if (input.keys.size === 0) input.latchedYaw = viewYaw();
    input.keys.add(k);
  };
  const onKeyUp = (e) => { const k = KEYMAP[e.code]; if (k) input.keys.delete(k); };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // ---------- 탭 → 동물 ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmpV = new THREE.Vector3();
  function tapAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const ray = raycaster.ray;
    let best = null, bestT = Infinity;
    for (const a of animals) {
      const m = models.get(a.uid);
      if (!m.group.visible) continue;
      m.parts.body.getWorldPosition(tmpV);
      const scale = m.group.scale.x;
      const rad = m.hitRadius * Math.max(0.7, scale);
      if (ray.distanceSqToPoint(tmpV) > rad * rad) continue;
      const t = tmpV.clone().sub(ray.origin).dot(ray.direction);
      if (t > 0 && t < bestT) { bestT = t; best = a; }
    }
    debug.lastTap = best ? best.species : 'miss';
    if (!best) return;
    const res = pokeAnimal(animals, best, car);
    playAnimal(res.sound);
    const m = models.get(best.uid);
    if (res.ride === 'board') {
      const anchor = carModel.anchors[best.slot];
      const from = m.group.getWorldPosition(new THREE.Vector3());
      anchor.attach(m.group);
      m.group.rotation.set(0, 0, 0);
      m.group.scale.setScalar(best.slot === 'cargo' ? 0.55 : 1);
      boarding.set(best.uid, { t: 0, from: anchor.worldToLocal(from) });
    } else if (res.ride === 'leave') {
      boarding.delete(best.uid);
      scene.attach(m.group);
      m.group.scale.setScalar(1);
    }
  }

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
  const carInput = { targetYaw: null, throttle: 0 };

  function readStick() {
    if (input.joyId !== null) return input.stick;
    if (input.keys.size) {
      const k = input.keys;
      const x = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0);
      const y = (k.has('u') ? 1 : 0) - (k.has('d') ? 1 : 0);
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len };
    }
    return debug.stick || { x: 0, y: 0 };
  }

  const update = (rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    time += dt;

    // 차
    const stick = readStick();
    if (debug.stick && input.joyId === null && !input.keys.size && !debug.latched) { input.latchedYaw = viewYaw(); debug.latched = true; }
    carInput.targetYaw = stickToYaw(stick, input.latchedYaw);
    carInput.throttle = carInput.targetYaw == null ? 0 : Math.min(1, Math.hypot(stick.x, stick.y));
    const ev = stepCar(car, carInput, terrain, dt);
    updateCarModel(carModel, car);
    engine.setSpeed(Math.abs(car.speed) / CAR.maxSpeed);
    if (ev.splash) {
      particles.burst(new THREE.Vector3(car.x, car.y + 0.3, car.z), new THREE.Vector3(0, 1, 0), 30, '#d8f2ff', 5, 0.8);
      playSplash();
    }
    if (car.inWater && car.speed > 1 && Math.random() < 0.6) {
      const back = new THREE.Vector3(-Math.sin(car.yaw), 0.6, -Math.cos(car.yaw));
      particles.burst(new THREE.Vector3(car.x, car.y + 0.2, car.z), back, 2, '#d8f2ff', 3, 0.6);
    }

    // 동물
    stepAnimals(animals, { car, ...terrain }, dt);
    for (const a of animals) {
      const m = models.get(a.uid);
      if (a.state === 'riding') {
        const b = boarding.get(a.uid);
        if (b) {
          b.t += dt;
          const k = Math.min(1, b.t / BOARD_TIME);
          m.group.position.copy(b.from).multiplyScalar(1 - k);
          m.group.position.y += Math.sin(k * Math.PI) * 1.5;
          if (k >= 1) boarding.delete(a.uid);
        } else m.group.position.set(0, 0, 0);
        m.group.getWorldPosition(tmpV);
        a.x = tmpV.x;
        a.z = tmpV.z;
        m.group.visible = true;
        animateAnimal(m, a, time, dt, fx);
        continue;
      }
      const near = Math.hypot(a.x - car.x, a.z - car.z) < ANIMAL_VIEW_DIST;
      m.group.visible = near;
      if (!near) continue;
      m.group.position.set(a.x, animalY(a), a.z);
      m.group.rotation.set(0, a.yaw, 0); // 차에서 내릴 때 남은 기울기 제거
      animateAnimal(m, a, time, dt, fx);
    }
    particles.update(dt);

    // 카메라
    cam.sinceDrag += dt;
    if (car.speed > 0.5) cam.yaw = lerpAngle(cam.yaw, car.yaw, Math.min(1, dt * 2.2));
    if (cam.sinceDrag > ORBIT_RETURN_DELAY && !pointers.size) {
      cam.orbitYaw = lerpAngle(cam.orbitYaw, 0, Math.min(1, dt * 1.5));
      cam.orbitPitch += (0 - cam.orbitPitch) * Math.min(1, dt * 1.5);
    }
    const vy = viewYaw();
    const dist = CAM_DIST * (1 + cam.orbitPitch * 0.3);
    const cx = car.x - Math.sin(vy) * dist * Math.cos(cam.orbitPitch * 0.6);
    const cz = car.z - Math.cos(vy) * dist * Math.cos(cam.orbitPitch * 0.6);
    let cy = car.y + CAM_HEIGHT + cam.orbitPitch * 6;
    cy = Math.max(cy, heightAt(island, cx, cz) + 1.5);
    camera.position.set(cx, cy, cz);
    camera.lookAt(car.x, car.y + 1.4, car.z);
    world.update(car);

    renderer.render(scene, camera);

    // 품질 안전장치(quality.js): 지속적으로 느릴 때만 해상도 배율 한 단계 낮춤
    if (quality.sample(rawDt) && pixelStep < PIXEL_STEPS.length - 1) {
      pixelStep++;
      renderer.setPixelRatio(PIXEL_STEPS[pixelStep]);
      resize();
    }
  };
  const loop = createLoop(update);
  loop.start();

  function animalY(a) {
    const h = heightAt(island, a.x, a.z);
    if (a.species === 'crocodile') return Math.max(h, -0.15); // 수면(0.05) 근처에 떠 있음
    if (a.species === 'hippo') return Math.max(h, -0.45);
    if (a.species === 'flamingo') return Math.max(h, -0.3);
    return h;
  }

  // 개발용 디버그 훅(헤드리스 캡처 스크립트가 조작)
  if (import.meta.env?.DEV) window.__jungle = { island, car, animals, cam, debug, tapAt, models, camera, doHonk, frame: update, input, carModel };

  return function unmount() {
    loop.stop();
    engine.stop();
    document.removeEventListener('visibilitychange', onVisibility);
    ro.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    joy.removeEventListener('pointerdown', onJoyDown);
    joy.removeEventListener('pointermove', onJoyMove);
    joy.removeEventListener('pointerup', onJoyUp);
    joy.removeEventListener('pointercancel', onJoyUp);
    horn.removeEventListener('pointerdown', onHornDown);
    canvas.removeEventListener('pointerdown', onCanvasDown);
    canvas.removeEventListener('pointermove', onCanvasMove);
    canvas.removeEventListener('pointerup', onCanvasUp);
    canvas.removeEventListener('pointercancel', onCanvasUp);
    particles.dispose();
    disposeScene(scene);
    world.dispose();
    disposeBrickCache();
    renderer.dispose();
    renderer.forceContextLoss();
    if (window.__jungle) delete window.__jungle;
    screen.remove();
  };
}

// ---------- 파티클(물보라·물줄기·거품) ----------
function createParticles(scene) {
  const MAX = 400;
  const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, roughness: 0.2 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const list = [];
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  for (let i = 0; i < MAX; i++) mesh.setColorAt(i, col.set('#ffffff'));
  mesh.count = 0;
  scene.add(mesh);
  return {
    burst(pos, dir, n, color, speed, life) {
      for (let i = 0; i < n && list.length < MAX; i++) {
        const v = new THREE.Vector3(dir.x + (Math.random() - 0.5) * 0.6, dir.y + (Math.random() - 0.5) * 0.4, dir.z + (Math.random() - 0.5) * 0.6)
          .normalize().multiplyScalar(speed * (0.6 + Math.random() * 0.6));
        list.push({ p: pos.clone(), v, life, max: life, color });
      }
    },
    update(dt) {
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const q = list[i];
        q.life -= dt;
        if (q.life <= 0) { list.splice(i, 1); continue; }
        q.v.y -= 9 * dt;
        q.p.addScaledVector(q.v, dt);
      }
      for (const q of list) {
        const s = 0.5 + (q.life / q.max) * 0.8;
        m4.makeScale(s, s, s).setPosition(q.p);
        mesh.setMatrixAt(n, m4);
        mesh.setColorAt(n, col.set(q.color));
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); },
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

function lerpAngle(a, b, k) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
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
