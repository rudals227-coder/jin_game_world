// 해상도 자동 조절 판단(순수 로직). 매 프레임 sample(dt)를 넣으면, 낮춰야 할 때 true를 돌려준다.
// - 처음 1초(셰이더 컴파일 등)와 reset() 직후는 무시
// - dt > 0.1초(앱 전환·탭 복귀 직후의 한 프레임)는 버리고 현재 창도 새로 시작
// - 2초 창 평균이 22ms를 넘는 '나쁜 창'이 두 번 연속일 때만 한 단계 낮춤
// - 프레임 간격이 일정한 30fps 고정(iOS 저전력 모드)은 GPU 부족이 아니므로 나쁜 창으로 치지 않음
const WARMUP = 1;
const WINDOW = 2;
const SLOW_AVG = 0.022;

export function createQualityMonitor() {
  let warm = 0, acc = 0, n = 0, min = Infinity, max = 0, badStreak = 0;
  const restartWindow = () => { acc = 0; n = 0; min = Infinity; max = 0; };
  return {
    sample(dt) {
      if (!(dt > 0)) return false;
      if (dt > 0.1) { restartWindow(); return false; }
      if (warm < WARMUP) { warm += dt; return false; }
      acc += dt; n++;
      if (dt < min) min = dt;
      if (dt > max) max = dt;
      if (acc < WINDOW) return false;
      const avg = acc / n;
      const steadyCap = max - min < 0.006 && avg > 0.03 && avg < 0.036;
      const bad = avg > SLOW_AVG && !steadyCap;
      restartWindow();
      badStreak = bad ? badStreak + 1 : 0;
      if (badStreak >= 2) { badStreak = 0; return true; }
      return false;
    },
    reset() { warm = 0; badStreak = 0; restartWindow(); },
  };
}
