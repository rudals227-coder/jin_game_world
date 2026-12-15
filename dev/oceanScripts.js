// 개발용 헤드리스 시나리오(window.__ocean 조작). ?script=<이름>&...
//   drive&turn=0&move=1&lift=0&t=3 : 입력 주입 t초 후 위치를 DRIVE 로 출력
//   place&at=shallow|mid|deep|secret|arch|bommie&light=1 : 잠수함을 해당 장소로 옮김(light=1이면 라이트 켬)
//   look&side=front|left|top       : 잠수함을 옆에서 보는 카메라(모델 확인용)
//   blur                           : ▲ 버튼 누른 채 blur → 1초간 위치 변화 없으면 BLUR_OK
//   grab&type=chest&shot=mid       : 그 종류 하나 위로 잠수함을 옮기고 🦀 반복 → GRAB_OK <type> <press수> <도감 증가>, SAVE_OK
//                                    shot=mid 이면 마지막 누름의 집는 순간에서 멈춤(캡처용)
//   book                           : 도감 열기
//   toast                          : 알림 A 1.5초 뒤 알림 B → 1초 뒤에도 B가 보이면 TOAST_OK
//   sounds                         : 녹음 로드 대기 후 SOUNDS <로드된 id들>
//   visit&sp=whale                 : 그 종 가장 가까운 개체 뒤쪽으로 잠수함 이동, 생물 고정 → VISIT
//   tap&sp=octopus                 : visit 후 화면 중앙(생물 위치) 탭 → TAP <sound> <action>, 행동 중간에서 멈춤
//   vortex                         : 비밀 장소로 가는 소용돌이로 들어가 SECRET_IN, 안의 소용돌이로 나와 SECRET_OUT
// 결과는 console.log 로 남기고, 헤드리스 캡처는 마지막 화면을 찍는다.
import { loadCollection, PICKUPS } from '../src/games/ocean/collection.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 헤드리스에선 RAF가 드물게 돌므로 게임 프레임을 직접 진행
const frames = (n) => { for (let i = 0; i < n; i++) window.__ocean.frame(1 / 60); };

const G = 201;
// 조건을 만족하는 격자점 중 맵 중심에 가까운 것
function findSpot(O, ok) {
  const H = O.sea.heights;
  let best = null, bestD = Infinity;
  for (let k = 0; k < H.length; k += 3) {
    const x = -200 + (k % G) * 2, z = -200 + Math.floor(k / G) * 2;
    if (!ok(H[k], x, z)) continue;
    const d = Math.hypot(x, z);
    if (d < bestD) { bestD = d; best = { x, z, f: H[k] }; }
  }
  return best;
}

function place(O, at) {
  const S = O.sea, sub = O.sub;
  const sd = (x, z) => Math.hypot(x - S.secret.x, z - S.secret.z);
  let p;
  if (at === 'shallow') p = { x: S.spawn.x, z: S.spawn.z, f: S.spawn.y - 4 };
  else if (at === 'mid') p = findSpot(O, (f, x, z) => f < -25 && f > -32 && sd(x, z) > 40);
  else if (at === 'deep') p = findSpot(O, (f, x, z) => f < -60 && sd(x, z) > 40);
  else if (at === 'secret') p = { x: S.secret.x, z: S.secret.z - 6, f: -40 };
  else if (at === 'bommie') { const b = S.bommies[0]; p = { x: b.x - 12, z: b.z, f: O.floor(b.x, b.z) + 1 }; sub.yaw = Math.PI / 2; }
  else if (at === 'arch') { const a = S.arches[0]; p = { x: a.x - Math.sin(a.yaw) * 14, z: a.z - Math.cos(a.yaw) * 14, f: a.spheres[0].y }; }
  sub.x = p.x; sub.z = p.z; sub.y = Math.min(-2, Math.max(p.f, O.floor(p.x, p.z)) + 4);
  if (at === 'arch') sub.yaw = S.arches[0].yaw;
  sub.speed = 0; sub.vy = 0;
  O.snapCam();
  frames(10);
  console.log('PLACE', at, sub.x.toFixed(1), sub.y.toFixed(1), sub.z.toFixed(1));
}

export async function run(params) {
  const O = window.__ocean;
  const name = params.get('script');
  const num = (k, d) => Number(params.get(k) ?? d);
  if (name === 'drive') {
    O.debug.drive = { turn: num('turn', 0), move: num('move', 0), lift: num('lift', 0) };
    frames(Math.round(num('t', 3) * 60));
    O.debug.drive = null;
    const s = O.sub;
    console.log('DRIVE', s.x.toFixed(2), s.y.toFixed(2), s.z.toFixed(2));
  } else if (name === 'place') {
    place(O, params.get('at'));
  } else if (name === 'look') {
    const s = O.sub, side = params.get('side') || 'front';
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    frames(5);
    const off = side === 'front' ? [fx * 7, 1.2, fz * 7] : side === 'top' ? [fx * 0.5, 8, fz * 0.5] : [fz * 7, 1, -fx * 7];
    O.debug.camFix = { x: s.x + off[0], y: s.y + off[1], z: s.z + off[2] };
    frames(3);
  } else if (name === 'blur') {
    const b = O.held;
    b.fwd = true;
    frames(30);
    window.dispatchEvent(new Event('blur'));
    const s = O.sub;
    frames(90); // 관성으로 조금 더 미끄러짐
    const x = s.x, z = s.z;
    frames(60);
    console.log(Math.hypot(s.x - x, s.z - z) < 0.01 && !b.fwd ? 'BLUR_OK' : 'BLUR_FAIL');
  }
  else if (name === 'grab') {
    const type = params.get('type') || 'shell';
    const s = O.sub;
    const it = O.sea.items.filter((q) => q.type === type && !q.taken).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    s.yaw = 0.6;
    s.x = it.x - Math.sin(s.yaw) * 1; s.z = it.z - Math.cos(s.yaw) * 1; s.y = Math.min(-2, it.y + 3.5);
    s.speed = 0; s.vy = 0;
    O.snapCam();
    frames(10);
    const before = Object.values(O.getCol()).reduce((a, b) => a + b, 0);
    let presses = 0;
    for (let n = 0; n < 5 && !it.taken; n++) {
      O.doClaw(); presses++;
      const last = it.stuck <= 1;
      if (params.get('shot') === 'mid' && last) { frames(42); break; }
      frames(100);
    }
    if (params.get('shot') !== 'mid') frames(80);
    const after = Object.values(O.getCol()).reduce((a, b) => a + b, 0);
    console.log('GRAB_OK', type, presses, after - before, 'expect', PICKUPS[type].yields.length, it.taken);
    const saved = Object.values(loadCollection()).reduce((a, b) => a + b, 0);
    console.log(saved === after ? 'SAVE_OK' : 'SAVE_FAIL', saved, after);
  } else if (name === 'vortex') {
    const S = O.sea, s = O.sub;
    const inSecret = () => Math.hypot(s.x - S.secret.x, s.z - S.secret.z) < S.secret.r;
    const ride = (v) => {
      // 소용돌이 6m 앞에서 바라보고 전진
      s.x = v.x - 6; s.y = v.y; s.z = v.z; s.yaw = Math.PI / 2; s.speed = 0; s.vy = 0;
      O.vortexState.phase = 'free';
      O.snapCam();
      O.debug.drive = { turn: 0, move: 1, lift: 0 };
      for (let i = 0; i < 600 && O.vortexState.phase !== 'cooldown'; i++) frames(1);
      O.debug.drive = null;
      const bub = document.querySelector('.ocean-bubbles');
      frames(6);
      const on = bub.classList.contains('on');
      frames(34);
      console.log(on && !bub.classList.contains('on') ? 'BUBBLE_OK' : 'BUBBLE_FAIL ' + on);
    };
    ride(S.vortices.find((v) => v.secret));
    console.log(inSecret() ? 'SECRET_IN' : 'SECRET_IN_FAIL');
    if (params.get('stay') !== '1') {
      ride(S.vortices.find((v) => Math.hypot(v.x - S.secret.x, v.z - S.secret.z) < S.secret.r));
      console.log(!inSecret() ? 'SECRET_OUT' : 'SECRET_OUT_FAIL');
    } else { O.toggleLight(); frames(5); }
  } else if (name === 'visit' || name === 'tap') {
    const sp = params.get('sp') || 'turtle';
    const s = O.sub, S = O.sea;
    const c = O.creatures.filter((q) => q.species === sp).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
    const big = sp === 'whale' ? 24 : sp === 'shark' || sp === 'dolphin' ? 10 : 6;
    const freeze = () => { c.home = { x: c.x, y: c.y, z: c.z }; c.wp = { x: c.x, y: c.y, z: c.z }; c.wpT = 99; };
    s.yaw = c.yaw + Math.PI * 0.75;
    s.x = c.x - Math.sin(s.yaw) * big; s.z = c.z - Math.cos(s.yaw) * big;
    s.y = Math.min(-2, Math.max(c.y + 1, O.floor(s.x, s.z) + 2));
    s.speed = 0; s.vy = 0;
    O.snapCam();
    freeze(); frames(10);
    console.log('VISIT', sp, c.x.toFixed(1), c.y.toFixed(1), c.z.toFixed(1));
    if (name === 'tap') {
      const v = new O.camera.position.constructor(c.x, c.y, c.z).project(O.camera);
      const r = document.querySelector('canvas').getBoundingClientRect();
      const res = O.tapAt(r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height);
      console.log('TAP', sp, res ? res.sound + ' ' + res.action : 'MISS');
      // 캡처용: 생물 옆 비스듬한 곳에서 생물을 바라봄
      const d = sp === 'whale' ? 22 : sp === 'shark' || sp === 'dolphin' || sp === 'ray' ? 6 : sp === 'fish' ? 6 : 3.2;
      const a = c.yaw + Math.PI / 3;
      O.debug.camFix = { x: c.x + Math.sin(a) * d, y: c.y + d * 0.35, z: c.z + Math.cos(a) * d, look: c };
      frames(Number(params.get('f') || 48));
    }
  } else if (name === 'toast') {
    O.showToast('A');
    await sleep(1500);
    O.showToast('B');
    await sleep(1000);
    const t = document.querySelector('.ocean-toast');
    console.log(!t.hidden && t.textContent === 'B' ? 'TOAST_OK' : 'TOAST_FAIL');
  } else if (name === 'sounds') {
    for (let i = 0; i < 40 && O.loadedSounds().length < 2; i++) await sleep(100);
    console.log('SOUNDS', O.loadedSounds().sort().join(','));
  } else if (name === 'book') {
    O.onBook();
  }
  if (params.get('light') === '1') { O.toggleLight(); frames(5); }
  await sleep(50);
  console.log('SCRIPT_DONE', name);
}
