// 개발용 헤드리스 시나리오(window.__ocean 조작). ?script=<이름>&...
//   drive&turn=0&move=1&lift=0&t=3 : 입력 주입 t초 후 위치를 DRIVE 로 출력
//   place&at=shallow|mid|deep|secret|arch&light=1 : 잠수함을 해당 장소로 옮김(light=1이면 라이트 켬)
//   look&side=front|left|top       : 잠수함을 옆에서 보는 카메라(모델 확인용)
//   blur                           : ▲ 버튼 누른 채 blur → 1초간 위치 변화 없으면 BLUR_OK
// 결과는 console.log 로 남기고, 헤드리스 캡처는 마지막 화면을 찍는다.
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
  if (params.get('light') === '1') { O.toggleLight(); frames(5); }
  await sleep(50);
  console.log('SCRIPT_DONE', name);
}
