// 깊이 → 물빛·안개·밝기 값. 순수(three 모름). depth는 양수 m(= -y).
// 세 지점(0m 밝은 하늘색, 35m 파랑, 70m 이상 어두운 남색) 사이를 smoothstep으로 잇는다.

export const DARK_DEPTH = 45; // 이 깊이 이상이면 "어두운 곳"(라이트 힌트)

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const STOPS = [
  { d: 0, fog: hex('#5fd3f0'), fogDensity: 0.012, ambient: 1.0, sun: 1.0, rays: 1.0 },
  { d: 35, fog: hex('#1f5fa8'), fogDensity: 0.022, ambient: 0.45, sun: 0.3, rays: 0.15 },
  { d: 70, fog: hex('#04101f'), fogDensity: 0.04, ambient: 0.08, sun: 0.0, rays: 0.0 },
];

const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

export function ambienceAt(depth) {
  const d = Math.max(0, depth);
  let i = 0;
  while (i < STOPS.length - 2 && d > STOPS[i + 1].d) i++;
  const a = STOPS[i], b = STOPS[i + 1];
  const t = smooth(Math.min(1, (d - a.d) / (b.d - a.d)));
  return {
    fog: a.fog.map((c, k) => mix(c, b.fog[k], t)),
    fogDensity: mix(a.fogDensity, b.fogDensity, t),
    ambient: mix(a.ambient, b.ambient, t),
    sun: mix(a.sun, b.sun, t),
    rays: mix(a.rays, b.rays, t),
  };
}
