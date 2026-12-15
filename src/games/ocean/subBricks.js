// 진이 블록 잠수함(SUB86) — 사진(asset/lego_submarine_photos.zip, IMG_5425~5430)을 보고 손으로 배치한 데이터. 순수(three 모름).
// 단위: x·z = 스터드(STUD m), y = 플레이트(PLATE m). x 왼쪽 +, 오른쪽 −. z 뒤 0 → 앞 +. y 바닥 0.
// 각진 부품은 SUB_BRICKS(정글 carBricks와 같은 형식 → buildBrickGroup), 둥근 부품은 SUB_ROUND(뷰가 기본 도형으로 만듦).
// 사진 특징: 앞 투명 반구 돔(안에 주황 의자), 회청색 몸체, 돔을 감싸는 노란 파이프 범퍼 + 라이트 4개,
// 범퍼 가로대 양끝 노란 투명 원형 라이트, 양옆 파란 덕트 프로펠러, 뒤 큰 7날 프로펠러, 위 흰 탱크, 배 밑 노란 집게.

export const SUB_COLORS = {
  sandBlue: '#6d8eb0',
  blue: '#0055bf',
  yellow: '#f2cd37',
  lightGray: '#a0a5a9',
  darkGray: '#6c6e68',
  black: '#1b2a34',
  white: '#f4f4f4',
  orange: '#fe8a18',
  transYellow: '#f5e663',
};
const C = SUB_COLORS;

const bricks = [];
function B(x0, x1, y0, y1, z0, z1, color, opts = {}) {
  bricks.push({ x: Math.min(x0, x1), y: y0, z: z0, w: Math.abs(x1 - x0), h: y1 - y0, d: z1 - z0, color, ...opts });
}

// 몸체(회청색)
B(-4, 4, 8, 24, 6, 22, C.sandBlue);
B(-3, 3, 24, 27, 9, 21, C.sandBlue);
B(-3, 3, 24, 27, 6, 9, C.sandBlue, { shape: 'wedge', slope: '-z' });
// 돔 둘레 칼라
B(-4.5, 4.5, 6, 26, 21, 23, C.sandBlue);
// 옆면 아래 검정 테크닉 빔 + 노란 프레임(배 밑 기계부)
for (const s of [1, -1]) B(s * 3, s * 4, 4, 8, 6, 22, C.black, { holes: true });
B(-3, 3, 2, 4, 8, 20, C.yellow);
B(-3, 3, 4, 8, 7, 21, C.darkGray);
// 뒤 프레임(큰 덕트 받침)
B(-3, 3, 8, 22, 3, 6, C.darkGray);
// 노란 꼬리 날개(뒤 양옆)
for (const s of [1, -1]) B(s * 3, s * 7, 18, 19, 0, 5, C.yellow, { shape: 'wedge', slope: '-z' });
// 옆 덕트 위 노란 날개 조각
for (const s of [1, -1]) B(s * 5.5, s * 6.5, 18, 24, 10, 14, C.yellow, { shape: 'wedge', slope: '+z' });
// 위 흰 탱크 + 검정 마개, 기어 노브
B(-1.5, 1.5, 27, 33, 11, 19, C.white);
B(-1.5, 1.5, 27, 33, 19, 20, C.black);
B(-0.5, 0.5, 27, 33, 21, 22, C.lightGray);
B(-1, 1, 33, 36, 20.5, 22.5, C.black);
// 범퍼 가로대(회색) — 양끝에 노란 투명 라이트
B(-7, 7, 26.5, 28, 21.5, 22.5, C.darkGray);
// 집게 받침(배 밑 앞쪽)
B(-1.5, 1.5, 4, 8, 19, 23, C.yellow);

export const SUB_BRICKS = bricks;

export const SUB_ROUND = {
  dome: { x: 0, y: 16, z: 23, r: 5 }, // +z를 향한 반구
  sideDucts: [
    { x: 6.5, y: 15, z: 14, r: 3, len: 3 },
    { x: -6.5, y: 15, z: 14, r: 3, len: 3 },
  ],
  rearDuct: { x: 0, y: 15, z: 1.5, r: 4, len: 3 },
  pipes: [
    // 돔 앞을 감싸는 ㄷ자 범퍼(위에서 본 모양, 사진 5426)
    { points: [[5.5, 27, 21], [5.5, 27, 29], [4.5, 27, 30.5], [-4.5, 27, 30.5], [-5.5, 27, 29], [-5.5, 27, 21]], r: 0.5 },
    // 몸체 위 노란 손잡이 파이프
    { points: [[3, 27, 21], [3, 30, 19], [-3, 30, 19], [-3, 27, 21]], r: 0.5 },
  ],
  lights: [
    { x: 3, y: 25, z: 30.6, r: 0.6, color: C.orange },
    { x: 1.4, y: 25, z: 30.6, r: 0.6, color: C.orange },
    { x: -1.4, y: 25, z: 30.6, r: 0.6, color: C.orange },
    { x: -3, y: 25, z: 30.6, r: 0.6, color: C.orange },
    { x: 7.2, y: 27.2, z: 22, r: 1.1, color: C.transYellow },
    { x: -7.2, y: 27.2, z: 22, r: 1.1, color: C.transYellow },
  ],
  props: [
    { x: 6.5, y: 15, z: 17.3, r: 2.8, blades: 5 },
    { x: -6.5, y: 15, z: 17.3, r: 2.8, blades: 5 },
    { x: 0, y: 15, z: -0.2, r: 3.8, blades: 7 },
  ],
  clawMount: { x: 0, y: 4, z: 21 },
};

export const SUB_ORIGIN = { x: 0, y: 16, z: 15 }; // 이 점이 sub.x/y/z
