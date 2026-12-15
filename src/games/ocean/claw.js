// 집게 — 상태 기계와 대상 선택. 순수 모델(three 모름).
// 접힘(idle) → 뻗기(extend) → 집기(grab) → 올리기(retract) → 접힘. 전체 1.5초.
// 대상 없음 = 허탕(miss)이어도 같은 동작("딸깍"). 박힌 물건(stuck>1)은 흔들기(tug)만 하고 stuck을 1 줄인다.

export const CLAW = {
  reach: 6, // 잠수함 아래로 팔이 닿는 깊이(m)
  radius: 2.5, // 기준점에서 수평 범위
  ahead: 1, // 기준점: 잠수함 앞 1m
  hintRadius: 5,
  hintReach: 16,
  tExtend: 0.5,
  tGrab: 0.3,
  tRetract: 0.7,
};

export function createClaw() {
  return { phase: 'idle', t: 0, target: null, mode: null };
}

export function findTarget(sub, items) {
  const rx = sub.x + Math.sin(sub.yaw) * CLAW.ahead, rz = sub.z + Math.cos(sub.yaw) * CLAW.ahead;
  let best = null, bestD = Infinity, hint = null, hintD = Infinity;
  for (const it of items) {
    if (it.taken) continue;
    const dy = sub.y - it.y;
    const h = Math.hypot(it.x - rx, it.z - rz);
    const d = Math.hypot(h, dy);
    if (dy >= -0.5 && dy <= CLAW.reach && h <= CLAW.radius) {
      if (d < bestD) { bestD = d; best = it; }
    } else if (dy >= -0.5 && dy <= CLAW.hintReach && h <= CLAW.hintRadius) {
      if (d < hintD) { hintD = d; hint = it; }
    }
  }
  if (best) return { item: best, hint: false };
  if (hint) return { item: hint, hint: true };
  return null;
}

export function pressClaw(claw, sub, items) {
  if (claw.phase !== 'idle') return false;
  const found = findTarget(sub, items);
  claw.phase = 'extend';
  claw.t = 0;
  if (found && !found.hint) {
    claw.target = found.item;
    claw.mode = found.item.stuck > 1 ? 'tug' : 'take';
  } else {
    claw.target = null;
    claw.mode = 'miss';
  }
  return true;
}

const DUR = { extend: CLAW.tExtend, grab: CLAW.tGrab, retract: CLAW.tRetract };
const NEXT = { extend: 'grab', grab: 'retract', retract: 'idle' };

// 집는 순간 손이 닿는가(누를 때 범위 + 1m 여유). 뻗는 사이 잠수함이 멀어지면 허탕.
function stillInReach(sub, it) {
  const rx = sub.x + Math.sin(sub.yaw) * CLAW.ahead, rz = sub.z + Math.cos(sub.yaw) * CLAW.ahead;
  const dy = sub.y - it.y;
  return dy >= -1.5 && dy <= CLAW.reach + 1 && Math.hypot(it.x - rx, it.z - rz) <= CLAW.radius + 1;
}

// sub를 주면 집는 순간 거리를 다시 확인(생략하면 확인 안 함)
export function stepClaw(claw, dt, sub) {
  const ev = { grabbed: null, tugged: null, done: false };
  if (claw.phase === 'idle') return ev;
  claw.t += dt;
  while (claw.phase !== 'idle' && claw.t >= DUR[claw.phase]) {
    claw.t -= DUR[claw.phase];
    claw.phase = NEXT[claw.phase];
    if (claw.phase === 'grab' && claw.target && sub && !stillInReach(sub, claw.target)) {
      claw.target = null;
      claw.mode = 'miss';
    }
    if (claw.phase === 'grab' && claw.target) {
      if (claw.mode === 'take') { claw.target.taken = true; ev.grabbed = claw.target; }
      else if (claw.mode === 'tug') { claw.target.stuck -= 1; ev.tugged = claw.target; }
    }
    if (claw.phase === 'idle') {
      claw.t = 0;
      claw.target = null;
      claw.mode = null;
      ev.done = true;
    }
  }
  return ev;
}

// 팔 뻗은 정도 0..1 (뷰 애니메이션용)
export function clawExtent(claw) {
  if (claw.phase === 'extend') return Math.min(1, claw.t / CLAW.tExtend);
  if (claw.phase === 'grab') return 1;
  if (claw.phase === 'retract') return Math.max(0, 1 - claw.t / CLAW.tRetract);
  return 0;
}

export function resetClaw(claw) {
  claw.phase = 'idle';
  claw.t = 0;
  claw.target = null;
  claw.mode = null;
}
