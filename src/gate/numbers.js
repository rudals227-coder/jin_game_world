// 관문 문제용 숫자 범위 (순수 모듈, DOM 모름).
// 단계별 두 항 덧셈 쌍 [a, b]. 뺄셈은 항상 (a+b) − b = a 로 만들어
// 받아내림 여부가 덧셈의 받아올림과 같아지게 한다.
//   L1: 한 자리 + 한 자리
//   L2: 두 자리 + 한 자리, 받아올림 없음
//   L3: 두 자리 + 두 자리, 일의 자리 받아올림, 합 ≤ 99
//   L4: 두 자리 + 두 자리, 일의·십의 자리 모두 받아올림 (합 100..198)
//   L5: 세 자리 + 두 자리, 일의 자리 받아올림

export function randInt(lo, hi, rng) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function pickPair(level, rng) {
  for (;;) {
    let a, b;
    if (level <= 1) {
      return [randInt(1, 9, rng), randInt(1, 9, rng)];
    } else if (level === 2) {
      a = randInt(10, 98, rng);
      if (a % 10 === 9) continue;
      b = randInt(1, 9 - (a % 10), rng);
      return [a, b];
    } else if (level === 3) {
      a = randInt(10, 89, rng);
      b = randInt(10, 89, rng);
      if ((a % 10) + (b % 10) >= 10 && a + b <= 99) return [a, b];
    } else if (level === 4) {
      a = randInt(10, 99, rng);
      b = randInt(10, 99, rng);
      if ((a % 10) + (b % 10) >= 10 && a + b >= 100) return [a, b];
    } else {
      a = randInt(100, 899, rng);
      b = randInt(10, 99, rng);
      if ((a % 10) + (b % 10) >= 10) return [a, b];
    }
  }
}

// 덧셈 문제의 항들. L4는 세 수(두 자리 + 한 자리 + 한 자리).
export function pickAddTerms(level, rng) {
  if (level === 4) return [randInt(10, 99, rng), randInt(1, 9, rng), randInt(1, 9, rng)];
  return pickPair(level, rng);
}
