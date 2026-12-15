// 소용돌이 — 흡입·회전·순간이동. 순수 모델(three 모름). 위험 요소가 아닌 놀이기구.
// free: pull 반경 안이면 중심으로 끌려감, capture 반경 안이면 spin 시작
// spin: 중심에 고정된 채 빙글빙글(조작 무시), spinTime 뒤 dest로 순간이동
// cooldown: 도착 후 잠깐은 다시 빨려 들어가지 않음

export const VORTEX = { pull: 9, capture: 3, pullSpeed: 2.5, spinTime: 1.5, spinRate: 9, cooldown: 3 };

export function createVortexState() {
  return { phase: 'free', t: 0, vortex: null };
}

export function isSpinning(state) {
  return state.phase === 'spin';
}

export function stepVortex(state, sub, vortices, dt) {
  const ev = { captured: null, teleported: null };
  if (state.phase === 'cooldown') {
    state.t += dt;
    if (state.t >= VORTEX.cooldown) { state.phase = 'free'; state.t = 0; }
    return ev;
  }
  if (state.phase === 'spin') {
    const v = state.vortex;
    state.t += dt;
    sub.x = v.x; sub.y = v.y; sub.z = v.z;
    sub.speed = 0; sub.vy = 0;
    sub.yaw += VORTEX.spinRate * dt;
    if (state.t >= VORTEX.spinTime) {
      sub.x = v.dest.x; sub.y = v.dest.y; sub.z = v.dest.z; sub.yaw = v.dest.yaw;
      state.phase = 'cooldown';
      state.t = 0;
      state.vortex = null;
      ev.teleported = v;
    }
    return ev;
  }
  // free
  let near = null, nd = Infinity;
  for (const v of vortices) {
    const d = Math.hypot(sub.x - v.x, sub.y - v.y, sub.z - v.z);
    if (d < nd) { nd = d; near = v; }
  }
  if (!near || nd >= VORTEX.pull) return ev;
  if (nd < VORTEX.capture) {
    state.phase = 'spin';
    state.t = 0;
    state.vortex = near;
    sub.speed = 0; sub.vy = 0;
    ev.captured = near;
    return ev;
  }
  const k = Math.min(nd, VORTEX.pullSpeed * (1 - nd / VORTEX.pull) * dt) / nd;
  sub.x += (near.x - sub.x) * k;
  sub.y += (near.y - sub.y) * k;
  sub.z += (near.z - sub.z) * k;
  return ev;
}
