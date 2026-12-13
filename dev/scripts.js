// 개발용 헤드리스 시나리오(window.__jungle 조작). ?script=<이름>&...
//   drive&sx=0&sy=1&t=3        : 조이스틱 주입 t초
//   visit&sp=elephant          : 차를 해당 동물 12m 앞으로 옮기고 바라보게
//   tap&sp=monkey              : visit 후 그 동물을 화면에서 탭
//   ride                       : 원숭이·앵무새·플라밍고를 차례로 태움
//   honk&sp=zebra              : visit 후 경적
//   place&at=cave|tunnel|valley|fall|inner|ford|arch|peak : 개정 2 장소로 차를 옮겨 바라보게
import * as THREE from 'three';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 헤드리스에선 RAF가 드물게 돌므로 게임 프레임을 직접 진행
const frames = async (n) => { for (let i = 0; i < n; i++) window.__jungle.frame(1 / 60); };

function visit(J, sp) {
  const a = J.animals.find((x) => x.species === sp);
  const ang = Math.atan2(J.island.spawn.x - a.x, J.island.spawn.z - a.z);
  J.car.x = a.x + Math.sin(ang) * 12;
  J.car.z = a.z + Math.cos(ang) * 12;
  J.car.yaw = Math.atan2(a.x - J.car.x, a.z - J.car.z);
  J.car._init = false;
  J.cam.yaw = J.car.yaw;
  return a;
}
function place(J, at) {
  const I = J.island, c = I.cave, v = I.valley;
  const look = (x, z, tx, tz) => { J.car.x = x; J.car.z = z; J.car.yaw = Math.atan2(tx - x, tz - z); };
  const fo = I.waterfalls.find((w) => w.kind === 'outer'), fi = I.waterfalls.find((w) => w.kind === 'inner');
  if (at === 'cave') look(c.bx + c.ux * 8, c.bz + c.uz * 8, c.ax, c.az);
  else if (at === 'tunnel') look((c.ax + c.bx) / 2 + c.ux * 3, (c.az + c.bz) / 2 + c.uz * 3, c.ax, c.az);
  else if (at === 'valley') look(c.ax, c.az, v.x, v.z);
  else if (at === 'fall') { const d = Math.hypot(fo.x1 - fo.x0, fo.z1 - fo.z0); look(fo.x1 + (fo.x1 - fo.x0) / d * 26, fo.z1 + (fo.z1 - fo.z0) / d * 26, fo.x1, fo.z1); }
  else if (at === 'inner') look(v.x, v.z, fi.x1, fi.z1);
  else if (at === 'ford') { const p = I.river.pts[I.river.fords[0]]; look(p.x + p.nx * 14, p.z + p.nz * 14, p.x, p.z); }
  else if (at === 'arch') { const a = I.arches[0]; look(a.x - Math.sin(a.yaw) * 14, a.z - Math.cos(a.yaw) * 14, a.x, a.z); }
  else if (at === 'peak') { const pk = [...I.peaks].sort((a, b) => b.h - a.h)[0]; look(pk.x, pk.z, v.x, v.z); }
  J.car._init = false;
  J.cam.yaw = J.car.yaw;
}
function tap(J, a) {
  const m = J.models.get(a.uid);
  const v = new THREE.Vector3();
  m.parts.body.getWorldPosition(v);
  v.project(J.camera);
  const r = document.querySelector('canvas').getBoundingClientRect();
  J.tapAt(r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height);
}

export async function run(p) {
  await sleep(300);
  const J = window.__jungle;
  const s = p.get('script');
  if (s === 'drive') {
    J.debug.drive = { steer: Number(p.get('steer') || 0), throttle: Number(p.get('thr') || 1) };
    await sleep(Number(p.get('t') || 3) * 1000);
    J.debug.drive = null;
  } else if (s === 'place') {
    place(J, p.get('at'));
    await frames(150);
    const m = J.mood || {};
    (window.__taps ||= []).push({ at: p.get('at'), valley: m.valley?.toFixed(2), cave: m.cave?.toFixed(2), y: J.car.y.toFixed(1) });
  } else if (s === 'visit') {
    visit(J, p.get('sp'));
  } else if (s === 'tap') {
    const a = visit(J, p.get('sp'));
    await frames(20);
    tap(J, a);
    await sleep(Number(p.get('t') || 0.8) * 1000);
  } else if (s === 'ride') {
    for (const sp of ['monkey', 'parrot', 'flamingo']) {
      const a = visit(J, sp);
      await frames(20);
      tap(J, a);
      (window.__taps ||= []).push([sp, J.debug.lastTap, a.state, Math.round(Math.hypot(a.x - J.car.x, a.z - J.car.z))]);
      await frames(50);
    }
    J.car.x = J.island.spawn.x; J.car.z = J.island.spawn.z; J.car._init = false;
    J.cam.orbitYaw = Number(p.get('oy') || 1.9); J.cam.orbitPitch = Number(p.get('op') || 0.15); J.cam.sinceDrag = -99;
    await frames(60);
  } else if (s === 'multi') {
    // 조이스틱(id 1) 누른 채 캔버스 드래그(id 2) + 동물 탭(id 3)
    const joy = document.querySelector('.jungle-gas');
    const cv = document.querySelector('canvas');
    const jr = joy.getBoundingClientRect();
    const pe = (t, el, id, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1 }));
    pe('pointerdown', joy, 1, jr.left + jr.width / 2, jr.top + 10);
    await frames(30);
    const yaw0 = J.cam.orbitYaw;
    pe('pointerdown', cv, 2, 600, 300);
    for (let i = 1; i <= 10; i++) { pe('pointermove', cv, 2, 600 + i * 15, 300); await frames(2); }
    const dragOk = J.cam.orbitYaw !== yaw0 && joy.classList.contains('on');
    pe('pointerup', cv, 2, 750, 300);
    const a = visit(J, 'giraffe');
    await frames(20);
    const m = J.models.get(a.uid); const v = new THREE.Vector3(); m.parts.body.getWorldPosition(v); v.project(J.camera);
    const r = cv.getBoundingClientRect();
    const tx = r.left + ((v.x + 1) / 2) * r.width, ty = r.top + ((1 - v.y) / 2) * r.height;
    pe('pointerdown', cv, 3, tx, ty); pe('pointerup', cv, 3, tx, ty);
    const tapOk = J.debug.lastTap === 'giraffe' && joy.classList.contains('on');
    await frames(30);
    const moving = J.car.speed > 1;
    pe('pointerup', joy, 1, jr.left + jr.width / 2, jr.top + 10);
    await frames(5);
    (window.__taps ||= []).push({ dragOk, tapOk, moving, joyReleased: !joy.classList.contains('on') });
  } else if (s === 'sounds') {
    const snd = await import('../src/games/jungle/sounds.js');
    const audio = await import('../src/engine/audio.js');
    await snd.loadAnimalSounds();
    const errs = [];
    for (const sp of ['elephant', 'giraffe', 'zebra', 'lion', 'tiger', 'monkey', 'parrot', 'crocodile', 'hippo', 'flamingo']) {
      try { snd.playAnimal(sp); } catch (e) { errs.push(sp + ':' + e.message); }
    }
    try { snd.playHorn(); snd.playSplash(); J.doHonk(); } catch (e) { errs.push('fx:' + e.message); }
    audio.setMuted(true);
    try { snd.playAnimal('lion'); J.debug.drive = { steer: 0, throttle: 1 }; await frames(30); } catch (e) { errs.push('muted:' + e.message); }
    audio.setMuted(false);
    (window.__taps ||= []).push({ loaded: snd.loadedSounds().sort(), ctx: audio.getAudioContext()?.state, errs });
  } else if (s === 'credits') {
    document.querySelector('[aria-label="소리 출처"]').click();
  } else if (s === 'unlock') {
    // 리뷰 #3: 제스처마다 오디오 재개를 시도해야 함(앱 전환 후 suspended/interrupted 복구)
    const audio = await import('../src/engine/audio.js');
    const c = audio.getAudioContext();
    let calls = 0;
    const orig = c.resume.bind(c);
    Object.defineProperty(c, 'state', { configurable: true, get: () => 'interrupted' });
    c.resume = () => { calls++; return orig(); };
    const cv = document.querySelector('canvas');
    for (let i = 0; i < 3; i++) {
      cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, clientX: 10, clientY: 10, bubbles: true }));
      cv.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, clientX: 10, clientY: 10, bubbles: true }));
    }
    (window.__taps ||= []).push({ resumeCalls: calls });
  } else if (s === 'leave') {
    // 리뷰 #4: 기운 차에서 내린 동물이 계속 기울어져 있으면 안 됨
    const a = visit(J, 'monkey');
    await frames(20);
    tap(J, a);
    await frames(50);
    const m = J.models.get(a.uid);
    J.carModel.group.rotation.set(-0.3, J.car.yaw, -0.25, 'YXZ');
    J.carModel.group.updateMatrixWorld(true);
    J.tapAt(...(() => { const v = new THREE.Vector3(); m.parts.body.getWorldPosition(v); v.project(J.camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; })());
    await frames(30);
    (window.__taps ||= []).push({ state: a.state, rx: +m.group.rotation.x.toFixed(3), rz: +m.group.rotation.z.toFixed(3) });
  } else if (s === 'honk') {
    visit(J, p.get('sp') || 'zebra');
    await frames(20);
    J.doHonk();
    J.debug.drive = { steer: -0.6, throttle: 1 };
    await sleep(1500);
  }
  const st = document.createElement('pre');
  st.id = 'status';
  st.textContent = JSON.stringify(window.__taps || []) + JSON.stringify(J.animals.filter((a) => a.state !== 'idle' && a.state !== 'wander').map((a) => [a.species, a.state, a.action, a.slot]));
  document.body.appendChild(st);
  window.__done = true;
}
