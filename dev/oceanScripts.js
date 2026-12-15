// 개발용 헤드리스 시나리오(window.__ocean 조작). ?script=<이름>&...
//   cam&at=deep               : (골격 확인용) 카메라를 가장 깊은 곳 바닥 위 8m로
// 결과는 console.log 로 남기고, 헤드리스 캡처는 마지막 화면을 찍는다.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 헤드리스에선 RAF가 드물게 돌므로 게임 프레임을 직접 진행
const frames = (n) => { for (let i = 0; i < n; i++) window.__ocean.frame(1 / 60); };

// 맵에서 가장 깊은 바닥 지점(비밀 장소 제외) 위 8m
function deepest(O) {
  const H = O.sea.heights, G = 201;
  let k = 0;
  for (let i = 0; i < H.length; i++) if (H[i] < H[k]) k = i;
  const x = -200 + (k % G) * 2, z = -200 + Math.floor(k / G) * 2;
  return { x, y: H[k] + 8, z };
}

export async function run(params) {
  const O = window.__ocean;
  const name = params.get('script');
  if (name === 'cam') {
    O.debug.camAt = deepest(O);
    frames(30);
  }
  await sleep(50);
  console.log('SCRIPT_DONE', name);
}
