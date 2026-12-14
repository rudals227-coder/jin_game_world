// 엔진 소리용 가상 변속기(순수 로직). 차 속도·가속 입력 → rpm·기어·변속 이벤트.
// 기어별 최고 속도(m/s) — 레고 트럭 정글 레이스의 GM 값을 이 차 최고속(14m/s)에 맞춤.
const GEAR_MAX = [3.5, 6.5, 9.5, 12.5, 16];
export const GEAR_TOP = GEAR_MAX.length - 1;
const IDLE = 900;
const RED = 6300;

export function createGearbox() {
  return { rpm: IDLE, gear: 0, reverse: false };
}

// speed: 부호 있는 차 속도(m/s), throttle: -1..1. 반환 { shifted }
export function stepGearbox(gb, speed, throttle, dt) {
  const sp = Math.abs(speed);
  let shifted = false;
  let target;
  gb.reverse = speed < -0.3;
  if (gb.reverse) {
    gb.gear = 0;
    target = 1000 + (sp / 6) * 4200;
  } else if (sp < 0.3) {
    gb.gear = 0;
    target = throttle > 0 ? RED * 0.75 : IDLE;
  } else {
    if (gb.gear < GEAR_TOP && sp > GEAR_MAX[gb.gear] * 0.96 && throttle > 0) {
      gb.gear++;
      shifted = true;
    } else if (gb.gear > 0 && sp < GEAR_MAX[gb.gear - 1] * 0.55) gb.gear--;
    const lo = gb.gear ? GEAR_MAX[gb.gear - 1] * 0.45 : 0;
    const frac = Math.max(0, Math.min(1.05, (sp - lo) / (GEAR_MAX[gb.gear] - lo)));
    target = IDLE + (RED - IDLE) * frac;
    if (throttle <= 0) target *= 0.93;
  }
  const rate = target > gb.rpm ? 5 : 2.5;
  gb.rpm += (target - gb.rpm) * Math.min(1, rate * dt);
  gb.rpm = Math.max(800, Math.min(7000, gb.rpm));
  return { shifted };
}
