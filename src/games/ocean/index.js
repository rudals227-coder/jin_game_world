// 해저 탐험 — 진이 블록 잠수함(SUB86)으로 매번 새로 생기는 바닷속을 탐험하며 집게로 보물을 캐는 게임.
// 게임 계약: mount(container) → unmount(). three.js는 이 모듈이 동적 import되므로 이 게임에서만 로드된다.
// 모델(순수): seabed / sub / claw / vortex / creatures / collection / ambience / subBricks. 뷰: world.js / models/*. 이 파일은 입력·카메라·루프 연결.
import * as THREE from 'three';
import { createLoop } from '../../engine/loop.js';
import { createMuteButton, resumeAudio } from '../../engine/audio.js';
import { generateSeabed, floorAt, SURFACE_Y } from './seabed.js';
import { SUB, createSub, stepSub } from './sub.js';
import { DARK_DEPTH } from './ambience.js';
import { buildWorld } from './world.js';
import { buildSub, updateSubModel } from './models/sub.js';
import { buildItems } from './models/items.js';
import { buildCreature, animateCreature, disposeCreatureCache } from './models/creatures.js';
import { spawnCreatures, stepCreatures, pokeCreature } from './creatures.js';
import { CREDITS, loadCreatureSounds, loadedSounds, playCreature, createSeaSound, playClaw, playCollect, playVortex } from './sounds.js';
import { CLAW, createClaw, findTarget, pressClaw, stepClaw, clawExtent, resetClaw } from './claw.js';
import { VORTEX, createVortexState, stepVortex, isSpinning } from './vortex.js';
import { KINDS, PICKUPS, loadCollection, saveCollection, addFinds, totalCount, foundKinds } from './collection.js';
import { disposeBrickCache } from '../jungle/models/brick.js';
import { createQualityMonitor } from '../jungle/quality.js';

const PIXEL_STEPS = [2, 1.5, 1.25, 1];
const CAM_DIST = 8;
const CAM_HEIGHT = 3;
const CAM_PITCH_RISE = 3; // 하강·상승 시 카메라 높이 변화(m)
const CAM_PITCH_LOOK = 3; // 하강·상승 시 바라보는 점 높이 변화(m)
const DRAG_PX = 8;
const TAP_MS = 300;
const ORBIT_RETURN_DELAY = 2;
const CAM_SAMPLES = [0.2, 0.4, 0.6, 0.8, 1]; // 잠수함→카메라 사이 언덕 가림 검사 지점
const ZONE_NAMES = { shallow: '얕은 산호초', mid: '중간 비탈', deep: '깊은 협곡' };
const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k]));

export function mount(container) {
  // ---------- DOM ----------
  const screen = el('div', 'game-screen');
  const topbar = el('div', 'game-topbar');
  const stage = el('div', 'game-stage');
  const hint = el('div', 'game-hint');
  const lightBtn = el('button', 'ocean-light');
  lightBtn.textContent = '💡';
  lightBtn.setAttribute('aria-label', '라이트');
  lightBtn.setAttribute('aria-pressed', 'false');
  const bookBtn = el('button', 'ocean-book-btn');
  bookBtn.setAttribute('aria-label', '수집 도감');
  const book = el('div', 'ocean-panel');
  book.hidden = true;
  const toast = el('div', 'ocean-toast');
  toast.hidden = true;
  const bubbles = el('div', 'ocean-bubbles');
  // 소리 출처 패널(정글 .jungle-credits 스타일 재사용)
  const credits = el('div', 'jungle-credits');
  credits.hidden = true;
  credits.innerHTML = '<h3>생물 소리 출처</h3><p>Wikimedia Commons 녹음을 잘라 다듬어 사용했어요. 다른 소리는 직접 만든 합성음이에요.</p>';
  const creditList = el('ul');
  for (const [name, who, lic] of CREDITS) {
    const li = el('li');
    li.textContent = name + ' — ' + who + ' (' + lic + ')';
    creditList.appendChild(li);
  }
  credits.appendChild(creditList);
  credits.appendChild(button('닫기', () => (credits.hidden = true)));
  const info = button('ⓘ', () => (credits.hidden = !credits.hidden));
  info.setAttribute('aria-label', '소리 출처');
  topbar.append(button('← 허브', () => (location.hash = '#/')), lightBtn, spacer(), bookBtn, info, createMuteButton());
  hint.textContent = '십자로 방향·위아래 · ▲▼ 앞뒤 · 🦀 집게로 보물 캐기 · 💡 라이트';
  screen.append(topbar, stage, hint);
  container.appendChild(screen);

  // 조종 버튼: 왼쪽 십자(돌기·위아래), 오른쪽 🦀 집게 / ▲ 앞 / ▼ 뒤
  const padL = el('div', 'ocean-pad ocean-pad-left');
  const padR = el('div', 'ocean-pad ocean-pad-right');
  const mkBtn = (key, label, aria, cls = '') => {
    const b = el('button', 'ocean-btn ' + cls);
    b.textContent = label;
    b.dataset.k = key;
    b.setAttribute('aria-label', aria);
    return b;
  };
  const moveBtns = [
    mkBtn('up', '⤒', '올라가기'),
    mkBtn('left', '◀', '왼쪽으로 돌기'),
    mkBtn('right', '▶', '오른쪽으로 돌기'),
    mkBtn('down', '⤓', '내려가기'),
    mkBtn('fwd', '▲', '앞으로', 'ocean-fwd'),
    mkBtn('back', '▼', '뒤로', 'ocean-back'),
  ];
  const clawBtn = mkBtn('claw', '🦀', '집게', 'ocean-claw');
  padL.append(...moveBtns.slice(0, 4));
  padR.append(clawBtn, moveBtns[4], moveBtns[5]);
  stage.append(padL, padR, book, toast, bubbles, credits);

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

  const sub = createSub(sea.spawn);
  const subModel = buildSub();
  scene.add(subModel.group);
  const items = buildItems(sea.items);
  scene.add(items.group);
  // 생물: 순수 모델 목록 + 3D 모델(같은 순서)
  const creatures = spawnCreatures(sea, seed);
  const creatureModels = creatures.map((c) => {
    const m = buildCreature(c.species);
    scene.add(m.group);
    return m;
  });
  const CREATURE_VIEW = 120;
  const creatureCtx = { sub, sea };

  // ---------- 집게·도감 ----------
  const claw = createClaw();
  const vortexState = createVortexState();
  let carried = null; // 집게에 들린 물건
  let col = loadCollection();
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const cancel = (id) => { clearTimeout(id); timers.delete(id); };
  const renderBookBtn = () => { bookBtn.textContent = '📖 ' + totalCount(col); };
  function renderBook() {
    book.innerHTML = '';
    const h = el('h3');
    h.textContent = '수집 도감 — 찾은 종류 ' + foundKinds(col) + ' / ' + KINDS.length;
    book.appendChild(h);
    for (const zone of ['shallow', 'mid', 'deep']) {
      const t = el('div', 'ocean-book-zone');
      t.textContent = ZONE_NAMES[zone];
      const grid = el('div', 'ocean-book-grid');
      for (const k of KINDS.filter((q) => q.zone === zone)) {
        const n = col[k.id];
        const cell = el('div', 'ocean-book-cell' + (n ? '' : ' unknown'));
        const e = el('div', 'e');
        e.textContent = k.emoji;
        const name = el('div', 'n');
        name.textContent = n ? k.name + ' ×' + n : '?';
        cell.append(e, name);
        grid.appendChild(cell);
      }
      book.append(t, grid);
    }
    book.appendChild(button('닫기', () => (book.hidden = true)));
  }
  renderBookBtn();
  const onBook = () => { renderBook(); book.hidden = !book.hidden; };
  bookBtn.addEventListener('click', onBook);
  let toastTimer = null;
  const showToast = (text) => {
    toast.textContent = text;
    toast.hidden = false;
    cancel(toastTimer); // 앞 알림의 타이머가 새 알림을 일찍 끄지 않게
    toastTimer = later(() => (toast.hidden = true), 2000);
  };
  const tmpW = new THREE.Vector3();
  // 집은 물건의 이모지가 집게 위치에서 도감 버튼으로 날아감
  function flyEmojis(kindIds) {
    subModel.claw.hold.getWorldPosition(tmpW).project(camera);
    const r = canvas.getBoundingClientRect(), b = bookBtn.getBoundingClientRect();
    const sx = r.left + (tmpW.x * 0.5 + 0.5) * r.width, sy = r.top + (-tmpW.y * 0.5 + 0.5) * r.height;
    kindIds.forEach((id, i) => {
      const f = el('div', 'ocean-fly');
      f.textContent = KIND[id].emoji;
      f.style.left = sx - 17 + (i - (kindIds.length - 1) / 2) * 26 + 'px';
      f.style.top = sy - 17 + 'px';
      document.body.appendChild(f);
      later(() => {
        const fr = f.getBoundingClientRect();
        f.style.transform = 'translate(' + (b.left + b.width / 2 - fr.left - 17) + 'px,' + (b.top + b.height / 2 - fr.top - 17) + 'px) scale(0.5)';
        f.style.opacity = '0.3';
      }, 250 + i * 90);
      later(() => f.remove(), 950 + i * 90);
    });
  }
  function collect(it) {
    items.remove(it);
    const yields = PICKUPS[it.type].yields;
    const r = addFinds(col, yields);
    col = r.col;
    saveCollection(col);
    flyEmojis(yields);
    later(renderBookBtn, 900);
    if (!book.hidden) renderBook();
    playCollect(r.newKinds.length > 0);
    if (r.newKinds.length) showToast('새로 발견! ' + r.newKinds.map((id) => KIND[id].emoji + ' ' + KIND[id].name).join(', '));
  }
  const quality = createQualityMonitor();
  loadCreatureSounds();
  const seaSound = createSeaSound();

  // ---------- 입력 상태 ----------
  const debug = { drive: null, camFix: null }; // 개발용(헤드리스 스크립트가 입력·고정 카메라 주입)
  const held = { up: false, down: false, left: false, right: false, fwd: false, back: false };
  const keys = new Set();
  const state = { light: false, lightUsed: false };
  const cam = { yaw: sub.yaw, orbitYaw: 0, orbitPitch: 0, sinceDrag: 99 };
  const pointers = new Map();
  const unlock = () => resumeAudio();

  const btnOn = (e) => {
    e.preventDefault();
    unlock();
    const b = e.currentTarget;
    held[b.dataset.k] = true;
    b.classList.add('on');
    try { b.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
  };
  const btnOff = (e) => {
    const b = e.currentTarget;
    held[b.dataset.k] = false;
    b.classList.remove('on');
  };
  const noMenu = (e) => e.preventDefault();
  for (const b of moveBtns) {
    b.addEventListener('pointerdown', btnOn);
    b.addEventListener('pointerup', btnOff);
    b.addEventListener('pointercancel', btnOff);
    b.addEventListener('lostpointercapture', btnOff);
    b.addEventListener('contextmenu', noMenu);
  }
  // 창을 벗어나거나 앱이 가려지면 눌림 상태 초기화(잠수함이 혼자 계속 움직이지 않게)
  const releaseAll = () => {
    for (const k in held) held[k] = false;
    keys.clear();
    for (const b of moveBtns) b.classList.remove('on');
  };
  window.addEventListener('blur', releaseAll);
  const onVisibility = () => {
    if (document.hidden) { seaSound.silence(); releaseAll(); }
    else quality.reset();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const toggleLight = () => {
    unlock();
    state.light = !state.light;
    if (state.light) state.lightUsed = true;
    lightBtn.setAttribute('aria-pressed', String(state.light));
  };
  const onLightDown = (e) => { e.preventDefault(); toggleLight(); };
  lightBtn.addEventListener('pointerdown', onLightDown);

  const doClaw = () => {
    unlock();
    if (pressClaw(claw, sub, sea.items)) playClaw('extend');
  };
  let prevClawPhase = 'idle';
  let bubbleUntil = 0;
  const onClawDown = (e) => {
    e.preventDefault();
    clawBtn.classList.add('on');
    later(() => clawBtn.classList.remove('on'), 150);
    doClaw();
  };
  clawBtn.addEventListener('pointerdown', onClawDown);
  clawBtn.addEventListener('contextmenu', noMenu);

  // 캔버스: 드래그 = 카메라 둘러보기, 짧은 탭 = 생물 터치(Task 12)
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
      cam.orbitPitch = Math.max(-0.5, Math.min(0.9, cam.orbitPitch + dy * 0.004));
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
  // 탭: 화면 좌표에서 광선을 쏘아 가장 가까운 생물을 톡
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmpC = new THREE.Vector3();
  function tapAt(clientX, clientY) {
    unlock();
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best = null, bestT = Infinity;
    creatures.forEach((c, i) => {
      const m = creatureModels[i];
      if (!m.group.visible) return;
      tmpC.set(c.x, c.y, c.z);
      const t = tmpC.clone().sub(ray.ray.origin).dot(ray.ray.direction);
      if (t < 0 || t > 60) return;
      const hr = m.hitRadius + 0.5 + t * 0.02; // 멀수록 조금 넉넉하게
      if (ray.ray.distanceSqToPoint(tmpC) < hr * hr && t < bestT) { best = c; bestT = t; }
    });
    if (!best) return null;
    const res = pokeCreature(best);
    playCreature(res.sound);
    return res;
  }

  // 키보드(PC)
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'fwd', ArrowDown: 'back', KeyW: 'up', PageUp: 'up', KeyS: 'down', PageDown: 'down' };
  const onKeyDown = (e) => {
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) doClaw(); return; }
    if (e.code === 'KeyL') { if (!e.repeat) toggleLight(); return; }
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    unlock();
    keys.add(k);
  };
  const onKeyUp = (e) => { const k = KEYMAP[e.code]; if (k) keys.delete(k); };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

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
  let camSnap = true;
  let clawView = 0; // 집게 동작 중엔 카메라가 살짝 위로 올라가 집게가 잘 보이게
  const isDown = (k) => held[k] || keys.has(k);
  const input = { turn: 0, move: 0, lift: 0 };
  const NO_INPUT = { turn: 0, move: 0, lift: 0 };
  function readInput() {
    if (debug.drive) return debug.drive;
    input.turn = (isDown('left') ? 1 : 0) - (isDown('right') ? 1 : 0);
    input.move = (isDown('fwd') ? 1 : 0) - (isDown('back') ? 1 : 0);
    input.lift = (isDown('up') ? 1 : 0) - (isDown('down') ? 1 : 0);
    return input;
  }
  const camTarget = new THREE.Vector3();
  const tmpAim = new THREE.Vector3();

  const update = (rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    time += dt;

    // 소용돌이: 빙글빙글 도는 동안은 조작 무시
    const spinning = isSpinning(vortexState);
    const inp = spinning ? NO_INPUT : readInput();
    stepSub(sub, inp, sea, dt);
    seaSound.update({ speed: Math.min(1, Math.abs(inp.move) + Math.abs(inp.turn) * 0.4), lift: Math.abs(inp.lift), depth: -sub.y }, dt);
    const vev = stepVortex(vortexState, sub, sea.vortices, dt);
    if (vev.captured) playVortex();
    if (vev.teleported) bubbleUntil = time + 0.4; // 순간이동 뒤 0.4초간 거품으로 카메라 이동을 가림
    bubbles.classList.toggle('on', (isSpinning(vortexState) && vortexState.t > VORTEX.spinTime - 0.35) || time < bubbleUntil);
    if (vev.teleported) {
      if (carried) { collect(carried); carried = null; }
      resetClaw(claw);
      camSnap = true;
      cam.yaw = sub.yaw;
    }

    // 집게
    const ev = stepClaw(claw, dt, sub);
    if (prevClawPhase === 'grab' && claw.phase !== 'grab') playClaw('clack');
    prevClawPhase = claw.phase;
    if (ev.tugged) { items.wiggle(ev.tugged); playClaw('tug'); }
    if (ev.grabbed) {
      carried = ev.grabbed;
      const m = items.modelOf(carried);
      if (m) subModel.claw.hold.attach(m);
      if (carried.type === 'chest' && m?.userData.lid) m.userData.lid.rotation.x = -1.1; // 뚜껑 열림
    }
    if (carried) items.modelOf(carried)?.position.multiplyScalar(Math.max(0, 1 - dt * 10));
    if (ev.done && carried) { collect(carried); carried = null; }
    const target = claw.phase === 'idle' ? findTarget(sub, sea.items) : claw.target ? { item: claw.target, hint: false } : null;
    const jaw = claw.phase === 'grab' ? claw.t / CLAW.tGrab : claw.phase === 'retract' ? (claw.mode === 'take' || carried ? 1 : Math.max(0, 1 - claw.t / 0.25)) : 0;
    if (claw.target) tmpAim.set(claw.target.x, claw.target.y + 0.25, claw.target.z);
    updateSubModel(subModel, sub, time, { extent: clawExtent(claw), jaw, light: state.light, aim: claw.target ? tmpAim : null });
    items.update(time, dt, target, camera.position);

    // 생물
    stepCreatures(creatures, creatureCtx, dt);
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i], m = creatureModels[i];
      m.group.visible = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < CREATURE_VIEW;
      if (!m.group.visible) continue;
      m.group.position.set(c.x, c.y, c.z);
      m.group.rotation.y = c.yaw;
      animateCreature(m, c, time);
    }

    // 라이트 힌트: 깊은 곳에서 아직 라이트를 한 번도 안 켰으면 💡 깜빡
    lightBtn.classList.toggle('ocean-blink', !state.lightUsed && SURFACE_Y - sub.y >= DARK_DEPTH);

    // 카메라
    cam.sinceDrag += dt;
    if (!spinning) cam.yaw = lerpAngle(cam.yaw, sub.yaw, Math.min(1, dt * 3));
    if (cam.sinceDrag > ORBIT_RETURN_DELAY && !pointers.size) {
      cam.orbitYaw = lerpAngle(cam.orbitYaw, 0, Math.min(1, dt * 1.5));
      cam.orbitPitch += (0 - cam.orbitPitch) * Math.min(1, dt * 1.5);
    }
    clawView += ((claw.phase === 'idle' ? 0 : 1) - clawView) * Math.min(1, dt * 3);
    const vy = cam.yaw + cam.orbitYaw;
    const flat = Math.cos(cam.orbitPitch * 0.7);
    let cx = sub.x - Math.sin(vy) * CAM_DIST * flat, cz = sub.z - Math.cos(vy) * CAM_DIST * flat;
    // 내려갈 땐(tilt>0) 위에서 내려다보고, 올라갈 땐 아래에서 올려다봄
    const pitchView = sub.tilt / SUB.maxTilt;
    let cy = sub.y + CAM_HEIGHT + cam.orbitPitch * 6 + clawView * 2.5 + pitchView * CAM_PITCH_RISE;
    // 잠수함과 카메라 사이를 언덕이 가리면 가린 곳 앞까지 카메라를 당김
    for (const t of CAM_SAMPLES) {
      const px = sub.x + (cx - sub.x) * t, pz = sub.z + (cz - sub.z) * t;
      if (sub.y + 0.6 + (cy - sub.y - 0.6) * t >= floorAt(sea, px, pz) + 0.8) continue;
      const k = Math.max(0.3, t - 0.2);
      cx = sub.x + (cx - sub.x) * k; cz = sub.z + (cz - sub.z) * k; cy = sub.y + (cy - sub.y) * k + 1;
      break;
    }
    cy = Math.min(SURFACE_Y - 0.3, Math.max(floorAt(sea, cx, cz) + 1.2, cy));
    camTarget.set(cx, cy, cz);
    if (camSnap) { camera.position.copy(camTarget); camSnap = false; }
    else camera.position.lerp(camTarget, Math.min(1, dt * 5));
    camera.lookAt(sub.x + Math.sin(sub.yaw) * 2, sub.y + 0.6 - pitchView * CAM_PITCH_LOOK, sub.z + Math.cos(sub.yaw) * 2);
    if (debug.camFix) { camera.position.copy(debug.camFix); const L = debug.camFix.look || sub; camera.lookAt(L.x, L.y, L.z); }

    world.update(camera.position, dt, state.light);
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
  if (import.meta.env?.DEV) window.__ocean = { floor: (x, z) => floorAt(sea, x, z), sea, sub, cam, state, debug, held, camera, world, subModel, frame: update, toggleLight, doClaw, lightBtn, claw, items, onBook, vortexState, creatures, creatureModels, tapAt, getCol: () => col, loadedSounds, showToast, snapCam: () => { camSnap = true; cam.yaw = sub.yaw; } };

  return function unmount() {
    loop.stop();
    seaSound.stop();
    document.removeEventListener('visibilitychange', onVisibility);
    ro.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', releaseAll);
    for (const b of moveBtns) {
      b.removeEventListener('pointerdown', btnOn);
      b.removeEventListener('pointerup', btnOff);
      b.removeEventListener('pointercancel', btnOff);
      b.removeEventListener('lostpointercapture', btnOff);
      b.removeEventListener('contextmenu', noMenu);
    }
    lightBtn.removeEventListener('pointerdown', onLightDown);
    bookBtn.removeEventListener('click', onBook);
    for (const id of timers) clearTimeout(id);
    for (const f of document.querySelectorAll('.ocean-fly')) f.remove();
    items.dispose();
    clawBtn.removeEventListener('pointerdown', onClawDown);
    clawBtn.removeEventListener('contextmenu', noMenu);
    canvas.removeEventListener('pointerdown', onCanvasDown);
    canvas.removeEventListener('pointermove', onCanvasMove);
    canvas.removeEventListener('pointerup', onCanvasUp);
    canvas.removeEventListener('pointercancel', onCanvasUp);
    disposeScene(scene);
    world.dispose();
    disposeBrickCache();
    disposeCreatureCache();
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
