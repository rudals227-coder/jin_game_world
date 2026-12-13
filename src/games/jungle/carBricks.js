// 진이 블록 차 — 사진(asset/lego_truck_1~5.jpg)을 보고 손으로 배치한 블록 데이터. 순수 데이터(three.js 모름).
// 단위: x·z = 스터드(STUD m), y = 플레이트(PLATE m). x 왼쪽 +, 오른쪽 −(차 로컬). z 뒤 0 → 앞 +. y 지면 0.
// 각 블록 {x,y,z,w,h,d,color} 는 최소 모서리 + 크기. rotX/rotY(도)는 블록 중심 기준 회전(경사 앞유리·보닛 트러스).
// shape:'wedge' + slope:'-z' 등은 해당 방향으로 높이가 낮아지는 경사 블록.

export const STUD = 0.15;
export const PLATE = 0.064;

export const PALETTE = {
  lime: '#a5ca18',
  lightGray: '#a0a5a9',
  darkGray: '#6c6e68',
  tan: '#e4cd9e',
  darkTan: '#958a73',
  nougat: '#aa7d55',
  reddishBrown: '#82422a',
  orange: '#fe8a18',
  red: '#c91a09',
  yellow: '#f2cd37',
  white: '#f4f4f4',
  black: '#1b2a34',
  darkBlue: '#0a3463',
  azure: '#36aebf',
  blue: '#0055bf',
  transLightBlue: { hex: '#aee9ef', opacity: 0.45 },
  transBlack: { hex: '#635f52', opacity: 0.6 },
  transRed: { hex: '#c91a09', opacity: 0.7 },
  transClear: { hex: '#ffffff', opacity: 0.3 },
};

export const ORIGIN_Z = 16.5; // 두 차축 가운데 = 모델 원점(z)

export const WHEEL = { radius: 7.3, width: 2.4 }; // radius: 플레이트, width: 스터드
export const WHEELS = [
  { side: 'L', axle: 'front', x: 5.2, z: 23, rim: 'gray' },
  { side: 'R', axle: 'front', x: -5.2, z: 23, rim: 'gray' },
  { side: 'L', axle: 'rear', x: 5.2, z: 10, rim: 'black' }, // 진이 차 실제 특징: 왼쪽 뒷바퀴만 검정 휠
  { side: 'R', axle: 'rear', x: -5.2, z: 10, rim: 'gray' },
];

// 짐칸 지붕 격자 루프랙(모델에서 다이아몬드 격자로 생성)
export const RACK = { x0: -4, x1: 4, z0: 0, z1: 11.5, y: 27, h: 1, color: 'darkGray' };

// 탑승 앵커(m, 모델 원점 기준)
export const RIDE_ANCHORS = {
  roof: { x: 0, y: 28.2 * PLATE, z: (5.5 - ORIGIN_Z) * STUD },
  cab: { x: 0.9 * STUD, y: 33.5 * PLATE, z: (16.6 - ORIGIN_Z) * STUD },
  cargo: { x: 0, y: 10 * PLATE, z: (5.5 - ORIGIN_Z) * STUD },
};

const bricks = [];
// 범위로 블록 추가: x0..x1(스터드), y0..y1(플레이트), z0..z1(스터드)
function B(x0, x1, y0, y1, z0, z1, color, opts = {}) {
  bricks.push({ x: Math.min(x0, x1), y: y0, z: z0, w: Math.abs(x1 - x0), h: y1 - y0, d: z1 - z0, color, ...opts });
}
// 옆면(두께 1스터드): s=+1 왼쪽(x 3..4), s=−1 오른쪽(x −4..−3)
function S(s, y0, y1, z0, z1, color, opts) {
  B(s * 3, s * 4, y0, y1, z0, z1, color, opts);
}

// ---------- 차대 ----------
B(-3, 3, 9, 11, 2, 27, 'darkBlue');


// ---------- 짐칸 (z 0..11) ----------
for (const s of [1, -1]) {
  const right = s < 0;
  // 아래 띠: 흰 테크닉 빔(뒤) + 진회색
  S(s, 9, 11, 0, 7, 'white', { holes: true });
  S(s, 9, 11, 7, 11, 'darkGray');
  S(s, 11, 13, 0, 1.5, 'white');
  S(s, 11, 13, 1.5, 4, 'black', { holes: true });
  S(s, 11, 12, 4, 5.5, right ? 'lime' : 'orange');
  S(s, 12, 13, 4, 5.5, right ? 'orange' : 'azure');
  S(s, 11, 13, 5.5, 8, 'black');
  S(s, 11, 13, 8, 11, 'yellow');
  S(s, 13, 14, 0, 6, 'azure');
  S(s, 13, 14, 6, 11, 'yellow');
  S(s, 14, 15, 0, 3, 'nougat');
  S(s, 14, 15, 3, 5.5, 'lightGray');
  // 뒤쪽 벽돌 기둥(갈색 계열 모자이크)
  S(s, 15, 17, 0, 2.5, 'nougat');
  S(s, 17, 19, 0, 2.5, 'reddishBrown');
  S(s, 19, 21, 0, 2.5, 'nougat');
  S(s, 21, 24, 0, 2.5, 'tan');
  // 작은 투명 창 + 위아래
  S(s, 15, 21, 2.5, 5.5, 'transClear');
  S(s, 21, 24, 2.5, 5.5, 'tan');
  // 큰 하늘색 투명 창(운전석 쪽)
  S(s, 14, 25, 5.5, 10.5, 'transLightBlue');
  S(s, 14, 27, 10.5, 11, 'lightGray');
  // 윗단
  S(s, 24, 25, 0, 5.5, right ? 'tan' : 'lightGray');
  S(s, 25, 27, 0, 1, 'azure');
  S(s, 25, 27, 1, 2, 'yellow');
  S(s, 25, 27, 2, 10.5, 'lightGray');
}
// 뒷벽
B(-3, 3, 9, 12, 0, 1, 'white', { holes: true });
B(-3, 3, 12, 15, 0, 1, 'reddishBrown');
B(-3, 3, 15, 19, 0, 1, 'nougat');
B(-3, 3, 19, 23, 0, 1, 'tan');
B(-3, 3, 23, 27, 0, 1, 'lightGray');
// 앞벽(운전석 쪽)
B(-3, 3, 14, 20, 10, 11, 'lightGray');
B(-3, 3, 20, 21, 10, 11, 'darkBlue');
B(-3, 3, 21, 27, 10, 11, 'lightGray');
// 짐칸 바닥 줄무늬(창과 루프랙 너머로 보임)
const floor = ['azure', 'orange', 'white', 'blue', 'orange', 'white'];
floor.forEach((c, i) => B(-3, 3, 9, 10, 1 + i * 1.5, 2.5 + i * 1.5, c));
B(-3, 3, 9, 10, 10, 10.5, 'red');
// 루프랙 테두리
B(-4, 4, 27, 28, 0, 0.4, 'darkGray');
B(-4, 4, 27, 28, 11.1, 11.5, 'darkGray');
B(3.6, 4, 27, 28, 0.4, 11.1, 'darkGray');
B(-4, -3.6, 27, 28, 0.4, 11.1, 'darkGray');

// ---------- 운전석 (z 11..19) — 사진 4 높이: 연두 블록 19..25, 앞유리 25..33, 흰 날개 33..37 ----------
for (const s of [1, -1]) {
  S(s, 14, 16, 11, 14.5, 'lightGray');
  S(s, 16, 20, 11, 14.5, 'tan');
  S(s, 20, 25, 11, 14.5, 'black', { studs: true });
  S(s, 14, 15, 14.5, 19, 'yellow');
  S(s, 15, 18, 14.5, 17, 'reddishBrown');
  S(s, 15, 18, 17, 19, 'tan');
  S(s, 18, 19, 14.5, 19, 'lightGray');
  S(s, 19, 25, 14.5, 19, 'lime', { studs: true });
  // 운전석 뒤 연두 세로 판
  B(s * 3, s * 3.4, 24, 35, 11, 12.5, 'lime');
}
B(-3, 3, 14, 24, 11, 14.5, 'darkGray'); // 운전석 속
B(-3, 3, 24, 25, 12, 14.5, 'black', { studs: true }); // 검정 스터드 판
B(-3, 3, 14, 25, 14.5, 19, 'lime', { studs: true }); // 연두 운전석 블록
B(-3, 3, 20, 33, 11, 12, 'lightGray'); // 운전석 뒷벽
B(-3, 3, 22, 23, 11, 12, 'darkBlue');
B(-2, 2, 25, 32, 13, 15.5, 'transLightBlue'); // 앞유리 뒤 하늘색 유리 블록
B(-3, 3, 25, 33, 16.2, 16.8, 'transBlack', { rotX: -22 }); // 경사 앞유리
B(-3, 3, 32, 33, 12, 15.3, 'lightGray'); // 지붕 받침
// 지붕 위 흰 날개 2개 + 가운데 검정·탄 블록
for (const s of [1, -1]) {
  B(s * 1.5, s * 3.5, 33, 34.5, 12.5, 15.5, 'white');
  B(s * 1.5, s * 3.5, 34.5, 36.5, 12.5, 15.5, 'white', { shape: 'wedge', slope: '-z' });
}
B(-1.5, 1.5, 33, 34, 12.5, 14.5, 'black');
B(-1.5, 1.5, 33, 34, 14.5, 15.5, 'tan', { studs: true });

// ---------- 보닛 (z 19..28) — 사진 4 높이: 옆면 14..24, 윗판 23..24 ----------
B(-3, 3, 11, 23, 19, 27, 'darkGray'); // 보닛 속 프레임
// 오른쪽(사진 1·4): 빨강·흰 판
S(-1, 14, 15, 19, 25, 'azure');
S(-1, 14, 15, 25, 27, 'blue');
S(-1, 15, 16, 19, 27, 'lightGray');
S(-1, 16, 18, 19, 21, 'tan');
S(-1, 16, 18, 21, 25, 'red');
S(-1, 16, 18, 25, 27, 'darkGray');
S(-1, 18, 19, 19, 23.5, 'darkGray');
S(-1, 18, 19, 23.5, 27, 'white');
S(-1, 19, 21, 19, 27, 'lightGray');
S(-1, 21, 23, 19, 22, 'nougat');
S(-1, 21, 23, 22, 27, 'lightGray');
S(-1, 23, 24, 19, 27, 'lightGray');
// 왼쪽(사진 2): 탄 스터드
S(1, 14, 15, 19, 27, 'darkBlue');
S(1, 15, 17, 19, 26, 'tan');
S(1, 15, 17, 26, 27, 'lightGray');
S(1, 17, 19, 19, 21, 'lightGray');
S(1, 17, 19, 21, 26, 'darkTan');
S(1, 19, 21, 19, 27, 'lightGray');
S(1, 21, 23, 19, 24, 'tan');
S(1, 21, 23, 24, 27, 'nougat');
S(1, 23, 24, 19, 27, 'lightGray');
// 아래 노란 곡면 패널(차체 따라 길게)
for (const s of [1, -1]) B(s * 3.6, s * 4, 10, 14, 7.5, 27, 'yellow');
// 보닛 윗면: 뒤쪽 회색 스터드 판, 앞쪽 오른쪽 빨강·왼쪽 탄, 가운데 진회색 망
B(-3.5, 3.5, 24, 25, 19, 23, 'lightGray', { studs: true });
B(-3.5, -1, 23.5, 24.5, 23, 27, 'red', { studs: true });
B(1, 3.5, 23.5, 24.5, 23, 27, 'tan', { studs: true });
B(-1, 1, 23, 24, 23, 27, 'darkGray');
B(-0.6, 0.6, 24, 24.5, 24, 25, 'reddishBrown', { studs: true });
// 삼각형 트러스(회색 판 프레임)
const truss = (x0, z0, x1, z1) => {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ang = (Math.atan2(x1 - x0, z1 - z0) * 180) / Math.PI;
  B(cx - 0.3, cx + 0.3, 25, 25.6, cz - len / 2, cz + len / 2, 'lightGray', { rotY: ang });
};
truss(-3, 20.5, -0.5, 27.3);
truss(3, 20.5, 0.5, 27.3);
B(-3.2, 3.2, 25, 25.6, 20, 21, 'lightGray');
B(-1, 1, 25, 25.6, 26.6, 27.6, 'lightGray');

// ---------- 앞 범퍼/그릴 ----------
B(-3, 3, 13, 23, 27, 28, 'lightGray'); // 그릴
B(-3.5, 3.5, 10, 13, 27.5, 28.5, 'darkGray'); // 범퍼
B(-1, 1, 10.5, 12.5, 28.5, 28.8, 'darkBlue');
for (const s of [1, -1]) {
  B(s * 2.5, s * 4.2, 18, 24, 26.5, 28.2, 'orange', { studs: true });
}
B(2.5, 4, 16, 18, 27, 28.2, 'reddishBrown');
B(-1, 1, 23, 24, 27.4, 28.4, 'transRed');
B(-0.5, 0.5, 20, 21.5, 28, 28.6, 'white');


export const CAR_BRICKS = bricks;
