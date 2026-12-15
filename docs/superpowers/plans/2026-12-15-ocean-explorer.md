# 해저 탐험 (Ocean Explorer) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 진이의 SUB86 블록 잠수함으로 산호초~깊은 협곡을 자유 탐험하며 집게로 보물을 캐 도감에 모으는 실패 없는 3D 게임 `ocean`을 추가한다.

**Architecture:** `src/games/ocean/`에 정글과 같은 모델/뷰 분리 구조로 만든다. 순수 모델(해저 생성·잠수함 물리·집게·소용돌이·생물·도감·깊이 분위기)은 three를 모르고 `node:test`로 검증한다. 뷰는 three.js로 그리며 정글의 블록 빌더·품질 모니터 등은 import로만 빌려 쓴다(정글 코드 무수정).

**Tech Stack:** 바닐라 JS(ESM), three.js 0.187(기존 의존성), Vite 5, `node:test`, Web Audio(`engine/audio.js`).

**Spec:** `docs/superpowers/specs/2026-12-15-ocean-explorer-design.md` — 실행자는 이 계획과 함께 반드시 읽는다.

## Global Constraints

- 게임 계약: `src/games/ocean/index.js`가 `export function mount(container)` → `unmount()` 반환.
- unmount 정리: 루프 정지, 모든 리스너 해제, `disposeScene(scene)` + `disposeBrickCache()` + `renderer.dispose()` + `renderer.forceContextLoss()`, 오디오 노드 정지, `window.__ocean` 삭제, DOM 제거.
- **정글 코드(`src/games/jungle/**`)는 수정하지 않는다.** import만 허용.
- 새 npm 의존성 금지.
- 입력은 Pointer Events만(마우스/터치 분기 금지). 캔버스 `touch-action: none`. safe-area 여백(`--safe-*`) 반영.
- 순수 모델 파일은 `three`를 import하지 않는다. 테스트는 옆에 `*.test.js`.
- 실패 요소 금지: 체력·산소·배터리·시간 제한·게임오버·데미지·실패 메시지 없음.
- 좌표: 단위 m, 맵 중심 원점, 수평 x–z, +y 위, **수면 y=0, 바닷속은 y<0**. 전방 `(sin yaw, cos yaw)`, three에서 `rotation.y = yaw` (정글과 동일).
- 도감 localStorage 키: `jgw.ocean.collection`. 접근 실패·깨진 값이면 빈 도감.
- 레지스트리 제목 "해저 탐험", id `ocean`.
- 주석·커밋 메시지 한국어. 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- 각 태스크 완료 시 `npm test` 전체 통과 유지.

## Review Focus

1. **허브 ↔ 게임 반복 왕복** — WebGL 컨텍스트·오디오 노드·window 리스너가 새지 않아야 함 → Task 8 하네스 `?remount=5` 검증, Task 14 재검증.
2. **잠수함 끼임** — 벽·아치·협곡 경사에서 어떤 입력을 넣어도 바닥/벽 속에 들어가거나 영영 못 나오는 일이 없어야 함 → Task 3 `무작위 입력 10초 후에도 바닥 위·맵 안` 테스트, Task 2 `소용돌이 도착지는 빈 물` 테스트.
3. **사파리 사생활 모드 등 localStorage 막힘·깨진 저장값** — 예외 없이 빈 도감으로 시작, 수집은 계속 동작 → Task 1 테스트.
4. **집게 연타 / 집게 동작 중 소용돌이 빨림** — 입력 무시·상태 초기화로 집게가 멈춘 채 남지 않아야 함 → Task 4 `busy 중 press 무시`, `resetClaw` 테스트, Task 11에서 순간이동 시 `resetClaw` 호출.
5. **앱 전환·창 blur 중 버튼 눌림 고착** — 잠수함이 혼자 계속 움직이면 안 됨 → Task 9 `releaseAll` 연결 + 하네스 스크립트 확인.

---

## 파일 구조

```
src/games/ocean/
  collection.js(+test)  수집품 종류 KINDS, 도감 누적·저장/로드
  ambience.js(+test)    깊이 → 물빛·안개·밝기·빛줄기 값 (순수)
  seabed.js(+test)      시드 기반 해저 생성·조회
  sub.js(+test)         잠수함 물리
  claw.js(+test)        집게 상태 기계·대상 선택
  vortex.js(+test)      소용돌이 흡입·회전·순간이동
  creatures.js(+test)   생물 11종 스폰·이동·반응
  subBricks.js(+test)   잠수함 블록 데이터
  world.js              지형·산호·해초·바위·아치·수면·물빛 (뷰)
  models/sub.js         잠수함 모델(프로펠러·집게·라이트 애니메이션)
  models/items.js       수집품 모델(반짝임 강조)
  models/creatures.js   생물 모델·행동 애니메이션
  sounds.js             녹음 로드 + 합성 효과음
  sounds/CREDITS.md, sounds/*.mp3
  index.js              DOM·버튼·카메라·루프·탭·도감 패널 연결
dev/ocean.html, dev/oceanScripts.js   개발 하네스(빌드 미포함)
src/games/registry.js   항목 + oceanCover 추가
src/styles.css          .ocean-* 스타일 추가
CLAUDE.md               참조 구현 섹션 추가
```

---

### Task 1: 수집품 종류와 도감 (`collection.js`)

**Files:**
- Create: `src/games/ocean/collection.js`
- Test: `src/games/ocean/collection.test.js`

**Interfaces:**
- Produces:
  - `KINDS: Array<{ id: string, name: string, emoji: string, zone: 'shallow'|'mid'|'deep' }>` — 도감 칸 14종, 아래 순서 그대로.
  - `PICKUPS: Record<string, { zone, yields: string[], stuck: number, glow: boolean, needsLight: boolean }>` — 바닷속에 놓이는 물건 종류. `yields`는 집으면 도감에 추가되는 KINDS id 목록.
  - `emptyCollection(): Record<string, number>` (모든 KINDS id → 0)
  - `loadCollection(storage?): Record<string, number>`
  - `saveCollection(col, storage?): void`
  - `addFinds(col, kindIds: string[]): { col: Record<string,number>, newKinds: string[] }` — 원본 불변, 새 객체 반환. `newKinds`는 이번에 0→1 이상이 된 종류(중복 없음, 입력 순서).
  - `totalCount(col): number`, `foundKinds(col): number`

KINDS (id, name, emoji, zone):
```
shell 조개껍데기 🐚 shallow | pearl 진주 🦪 shallow | starfish 불가사리 ⭐ shallow | conch 소라 🐌 shallow | pebble 예쁜 돌 🪨 shallow
coral 산호 조각 🪸 mid | seaglass 바다유리 🧊 mid | anchor 오래된 닻 ⚓ mid | bottle 병 속 편지 📜 mid
coin 금화 🪙 deep | gem 보석 💎 deep | crystal 빛나는 크리스털 🔮 deep | crown 황금 왕관 👑 deep | vase 고대 항아리 🏺 deep
```
PICKUPS (id → yields / stuck / glow / needsLight):
```
shell→[shell] | clam→[pearl] | starfish→[starfish] | conch→[conch] | pebble→[pebble]      (shallow, stuck 0)
coral→[coral] | seaglass→[seaglass] | anchor→[anchor] | bottle→[bottle]                    (mid, stuck 0)
chest→[coin,coin,coin,gem,gem] stuck 3 needsLight | crystal→[crystal] stuck 2 glow | crown→[crown] needsLight | vase→[vase] needsLight   (deep)
```

- [ ] **Step 1: 실패하는 테스트 작성** — `collection.test.js`:
  - `KINDS는 14종이고 id가 겹치지 않는다`
  - `PICKUPS의 yields는 모두 KINDS id다`
  - `addFinds: 처음 찾은 종류만 newKinds에 들어간다` — `addFinds(emptyCollection(), ['coin','coin','gem'])` → `col.coin===2, col.gem===1, newKinds` deepEqual `['coin','gem']`; 다시 `addFinds(그 col, ['coin'])` → `newKinds` `[]`, 원본 `col.coin===2` 그대로.
  - `load/save 왕복` — 가짜 storage(`{getItem,setItem}` Map 기반)에 save 후 load하면 같은 값.
  - `깨진 값이면 빈 도감` — getItem이 `'{oops'`, `'[1,2]'`, `'{"coin":-3,"zzz":5,"gem":"x"}'` 반환 → 결과는 `emptyCollection()`과 같되, 세 번째 경우만 알 수 없는 키·음수·비숫자는 버리고 0으로(즉 전부 0).
  - `storage 접근이 예외여도 load는 빈 도감, save는 조용히 무시` — getItem/setItem이 throw.
  - `totalCount/foundKinds` — `{coin:2, gem:1, 나머지 0}` → 3 / 2.
- [ ] **Step 2: 실행해 실패 확인** — `node --test src/games/ocean/collection.test.js` → FAIL(모듈 없음).
- [ ] **Step 3: 구현** — `gate/store.js`와 같은 패턴(`const ls = (s) => s ?? globalThis.localStorage`, try/catch). 저장 형식은 `JSON.stringify(col)`; load는 KINDS id마다 0 이상의 정수만 채택.
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS.
- [ ] **Step 5: 커밋** — `feat(ocean): 수집품 종류와 도감 저장 모델`

---

### Task 2: 깊이 분위기 + 해저 생성 (`ambience.js`, `seabed.js`)

**Files:**
- Create: `src/games/ocean/ambience.js`, `src/games/ocean/seabed.js`
- Test: `src/games/ocean/ambience.test.js`, `src/games/ocean/seabed.test.js`

**Interfaces:**
- Consumes: `mulberry32` from `../jungle/island.js`; `PICKUPS` from `./collection.js`.
- Produces (`seabed.js`):
  - 상수: `WORLD_SIZE = 400`, `GRID = 201`(2m 간격), `SURFACE_Y = 0`, `ZONE = { SHALLOW: 'shallow', MID: 'mid', DEEP: 'deep' }`, `SHALLOW_FLOOR = -18`, `DEEP_FLOOR = -40`.
  - `generateSeabed(seed: number): Sea` where
    ```
    Sea = {
      seed, heights: Float32Array(GRID*GRID),
      spawn: { x, y, z, yaw },
      solids: Array<{ x, y, z, r }>,          // 바위·아치 충돌 구
      rocks: Array<{ x, y, z, r }>,           // 시각용(solids와 같은 값 참조 가능)
      arches: Array<{ x, z, yaw, span, height, spheres: Array<{x,y,z,r}> }>,
      corals: Array<{ x, y, z, kind: 0..4, scale, hue }>,   // 시각용, 얕은 구역
      kelp: Array<{ x, y, z, height }>,                      // 시각용, 얕음·중간
      items: Array<{ uid, type: keyof PICKUPS, x, y, z, stuck, taken: false }>,
      vortices: Array<{ uid, x, y, z, dest: { x, y, z, yaw }, secret: boolean }>,
      secret: { x, z, r },                    // 바위벽 구덩이 안쪽 반경
    }
    ```
  - `floorAt(sea, x, z): number` (격자 쌍선형 보간, 맵 밖은 `SURFACE_Y`)
  - `zoneAt(sea, x, z): 'shallow'|'mid'|'deep'` (floor > -18 shallow, > -40 mid, 그 외 deep)
  - `inSecret(sea, x, z): boolean` (`hypot(x-secret.x, z-secret.z) < secret.r`)
- Produces (`ambience.js`):
  - `ambienceAt(depth: number): { fog: [r,g,b] (0..1), fogDensity, ambient, sun, rays }` — depth는 양수 m(= -y). depth 0: fog ≈ 밝은 하늘색 `#5fd3f0`, depth 35: 파랑 `#1f5fa8`, depth ≥ 70: 어두운 남색 `#04101f`. `ambient`(0..1)·`sun`·`rays`는 깊이에 따라 단조 감소, `fogDensity`는 단조 증가. 값은 위 세 지점 사이 smoothstep 보간.
  - `DARK_DEPTH = 45` — 이 깊이 이상이면 "어두운 곳"(라이트 힌트 트리거, Task 9).

생성 규칙(값은 스펙 결정 + 튜닝 시작점):
- 반경 r(중심 거리) 기준 기본 바닥: r<70 산호초 고원 `-8 + 2·fbm`(-6~-12); 70~130 비탈로 -30까지; 130~185 깊은 구역 `-45`에 협곡(능선형 노이즈 `1-|fbm|`)으로 -75까지 파임; 185~200 가장자리 둔덕이 `SURFACE_Y`(0)까지 상승.
- `secret`: 깊은 구역 r=150, 무작위 각도, 안쪽 반경 r=20 바닥 -40, 20~28 링은 높이 0(수면까지 벽). 정글 `island.js`의 `valueNoise/fbm/smoothstep`과 같은 방식의 노이즈를 이 파일 안에 둔다(정글 파일은 export하지 않으므로 복사 허용).
- spawn: 중심 근처 산호초, `y = -4`, 바닥보다 최소 3m 위.
- arches 10개(중간·깊은 구역, secret 밖): 반원 위 구 7개 `r=2.2`, span 12, height 9.
- rocks 40개(구, r 1.5~3.5, 바닥에 반쯤 박힘). solids = rocks + 모든 arch spheres.
- corals 400, kelp 200 (spawn 주변 6m 비움).
- items: 구역별 PICKUP 종류마다 shallow 8개·mid 6개·deep 4개, `crown`은 2개. secret 안에 chest 2·crown 1·crystal 3 추가. `y = floorAt + 0.2`, `stuck = PICKUPS[type].stuck`, 서로 3m 이상·solids 밖.
- vortices 4개: (a) 얕음→깊음, (b) 깊음→얕음, (c) 깊은 구역(secret 밖)→secret 안(`secret:true`), (d) secret 안→spawn 근처. 각 위치 y는 바닥+4, dest는 바닥+4·solids 밖·소용돌이 자신과 8m 이상 떨어짐.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `ambience.test.js`: `깊이 0은 밝고 70은 어둡다`(ambient(0) > 0.8, ambient(70) < 0.15), `ambient는 단조 감소, fogDensity는 단조 증가`(0..90을 1m 간격 비교), `fog 색은 0..1 범위`.
  - `seabed.test.js` (seed 1, 2, 3 각각):
    - `같은 시드는 같은 바다` — heights 일부·items 길이 동일.
    - `spawn은 얕은 구역, 바닥보다 3m 이상 위, solids와 겹치지 않음`.
    - `세 구역이 모두 존재` — 8m 격자 표본에서 zone별 개수 > 50.
    - `가장자리는 막혀 있음` — r=199 원 위 36점에서 `floorAt >= -0.5`.
    - `비밀 장소는 벽으로 둘러싸임` — secret 중심에서 16방향 직선을 r+15까지 걸을 때 각 방향마다 `floorAt >= -0.5`인 점이 있다; 안쪽 중심 바닥 < -30.
    - `수집품은 지정 구역에 있고 바닥 바로 위` — item마다 `zoneAt` === `PICKUPS[type].zone`(secret 안 것은 deep), `|y - (floorAt+0.2)| < 0.01`, solids 밖.
    - `소용돌이 4개, secret 진입·탈출 경로가 있다` — `inSecret(dest)`인 vortex 정확히 1개(그 자신은 secret 밖), secret 안에 있는 vortex의 dest는 secret 밖.
    - `소용돌이 도착지는 빈 물` — dest.y가 바닥+2 이상, `SURFACE_Y - 1.5` 이하, 모든 solids 중심에서 r+2 이상.
- [ ] **Step 2: 실패 확인** — `node --test src/games/ocean/ambience.test.js src/games/ocean/seabed.test.js` → FAIL.
- [ ] **Step 3: `ambience.js` 구현** (세 지점 보간).
- [ ] **Step 4: `seabed.js` 구현** (위 규칙. 배치 실패 시 재시도 상한 두고 넘기기).
- [ ] **Step 5: 통과 확인** — 같은 명령 → PASS. 생성 시간 `console.time`으로 한 번 재서 200ms 이하인지 확인(넘으면 격자/개수 조정).
- [ ] **Step 6: 커밋** — `feat(ocean): 깊이별 해저 생성과 분위기 값`

---

### Task 3: 잠수함 물리 (`sub.js`)

**Files:**
- Create: `src/games/ocean/sub.js`
- Test: `src/games/ocean/sub.test.js`

**Interfaces:**
- Consumes: `Sea`, `floorAt`, `SURFACE_Y`, `WORLD_SIZE` from `./seabed.js`.
- Produces:
  - `SUB = { maxSpeed: 6, reverseMax: 3, accel: 4, drag: 2.5, turnRate: 1.4, turnResp: 5, vMax: 3, vAccel: 5, vDrag: 4, radius: 1.3, clearance: 1.2, ceiling: SURFACE_Y - 1.2, maxClimb: 1.5 }`
  - `createSub(spawn: {x,y,z,yaw}): Sub` — `{ x, y, z, yaw, speed, vy, turn, propSpin, tilt, bumped: false }`
  - `stepSub(sub, input: { turn: -1..1 (왼쪽 +), move: -1..1, lift: -1..1 (위 +) }, sea, dt): { bumped: boolean }` — dt는 내부에서 0.05로 자름.
  - `pushOut(sub, solids)` (내부용이지만 export해 테스트)

규칙:
- 회전: `turn`을 `turnResp`로 부드럽게 따라가고 `yaw += turn·turnRate·dt` (왼쪽 +면 yaw 증가, 정글과 같은 부호).
- 전후: `move`에 따라 `accel`로 가속, 입력 0이면 `drag`로 0을 향해 감속. 상하도 같은 방식(`vAccel`/`vDrag`). **입력이 모두 0이면 속도는 0으로 수렴하고 위치는 고정**(가라앉거나 뜨지 않음).
- 높이 제한: `y ≤ SUB.ceiling`, `y ≥ floorAt + clearance`.
- 수평 이동은 x, z 축 분리 시도(미끄러짐): 새 위치의 `need = floorAt(new) + clearance`가 `ceiling`보다 높으면 그 축 이동 거부. 아니고 `need > y`면 `need - y ≤ maxClimb × 이동거리`일 때만 허용하며 `y = need`(경사를 타고 부드럽게 올라감), 아니면 그 축 거부. 거부 시 그 방향 속도 성분 0으로, `bumped = true`.
- solids: 구 중심과의 3D 거리 < `r + radius`면 바깥으로 밀어내고 `bumped = true`. 밀어낸 뒤 다시 높이 제한 적용.
- 맵 밖(|x|,|z| > WORLD_SIZE/2 - 4) 금지.
- `tilt`: 상하 속도에 비례한 시각용 기울기(±0.2rad), `propSpin`: 속도에 비례 누적.

- [ ] **Step 1: 실패하는 테스트 작성** (seed 1 바다 사용)
  - `입력이 없으면 제자리에 떠 있다` — spawn에서 5초(dt 1/60) 무입력 → 위치 변화 < 0.01.
  - `앞으로 가면 yaw 방향으로 이동하고 최고속을 넘지 않는다`.
  - `왼쪽(turn +1)은 yaw 증가`.
  - `수면 위로 못 나가고 바닥 밑으로 못 들어간다` — lift +1 10초 → `y ≤ ceiling`; lift -1 10초 → `y ≥ floorAt+clearance - 1e-6`.
  - `가장자리 벽은 못 넘는다` — 중심에서 바깥쪽을 보고 move +1 120초 → r < 196.
  - `비밀 장소 벽은 바깥에서 못 넘는다` — secret 바깥 r+12 지점에서 중심을 보고 move +1, lift +1 60초 → `inSecret`가 끝까지 false.
  - `바위 안으로 들어가지 않는다` — solids[0] 쪽으로 돌진 10초 → 매 프레임 `dist ≥ r + radius - 0.05`.
  - `무작위 입력 10초 후에도 바닥 위·맵 안` (Review Focus 2) — rng 시드 고정, 시작점 20곳(각 구역), 0.5초마다 입력 무작위 → 매 프레임 `y ≥ floorAt + clearance - 1e-6`, `y ≤ ceiling`, 어떤 solid와도 겹침 < 0.05.
- [ ] **Step 2: 실패 확인** — `node --test src/games/ocean/sub.test.js` → FAIL.
- [ ] **Step 3: 구현** (위 규칙).
- [ ] **Step 4: 통과 확인** → PASS.
- [ ] **Step 5: 커밋** — `feat(ocean): 잠수함 물리(상하 이동·떠 있기·미끄러지는 충돌)`

---

### Task 4: 집게 (`claw.js`)

**Files:**
- Create: `src/games/ocean/claw.js`
- Test: `src/games/ocean/claw.test.js`

**Interfaces:**
- Consumes: `Sub` 모양 `{x,y,z,yaw}`, `Sea.items`, `PICKUPS` from `./collection.js`.
- Produces:
  - `CLAW = { reach: 6, radius: 2.5, ahead: 1, hintRadius: 5, hintReach: 16, tExtend: 0.5, tGrab: 0.3, tRetract: 0.7 }` (합 1.5초)
  - `createClaw(): Claw` — `{ phase: 'idle'|'extend'|'grab'|'retract', t: 0, target: null, mode: null }` (`mode`: `'take'|'tug'|'miss'`)
  - `findTarget(sub, items): { item, hint: false } | { item, hint: true } | null` — 기준점 = 잠수함 앞 `ahead`m 수평 위치. 미수집 item 중 `dy = sub.y - item.y ∈ [-0.5, reach]` 이고 수평거리 ≤ `radius`인 가장 가까운 것 → `hint:false`. 없으면 `dy ≤ hintReach` 이고 수평거리 ≤ `hintRadius`인 가장 가까운 것 → `hint:true`. 둘 다 없으면 null.
  - `pressClaw(claw, sub, items): boolean` — `phase !== 'idle'`이면 false(무시). 아니면 extend 시작. 대상(`hint:false`)이 있으면 `target` 고정, `mode` = `item.stuck > 0 ? 'tug' : 'take'`, 없으면 `mode = 'miss'`. true 반환.
  - `stepClaw(claw, dt): { grabbed: Item|null, tugged: Item|null, done: boolean }` — grab 단계 진입 순간: `take`면 `item.taken = true`, `grabbed = item`; `tug`면 `item.stuck -= 1`, `tugged = item`. retract가 끝나면 `done = true`, idle 복귀.
  - `clawExtent(claw): number` 0..1 (뷰 애니메이션용: extend 0→1, grab 1, retract 1→0)
  - `resetClaw(claw)` — 즉시 idle, target null.
- 동작 중 잠수함이 움직여도 상태 기계는 그대로 진행(스펙 "동작 중 이동 가능").
- `tug` 횟수가 0이 된 다음 press는 `take`가 된다(chest 3번째 누름에서 수집되는 게 아니라 **stuck 3이면 tug 3번 + take 1번**이 되지 않도록): `pressClaw`에서 `item.stuck > 1 ? 'tug' : 'take'`로 판정하고 tug 시 1 감소 — 즉 stuck 3 → 3번째 누름에 뽑힘. 테스트로 고정.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `범위 안 가장 가까운 물건을 고른다` — 잠수함 y=-10, 앞 1m 아래 item 2개(y -14, -15.5) → 더 가까운 것.
  - `너무 높으면 hint` — 잠수함 y=-3, item y=-15(dy 12) 수평 1m → `{hint:true}`.
  - `아무것도 없으면 null, 누르면 miss로 1.5초 후 idle` — stepClaw를 1/60으로 돌려 `done`이 1.5±0.05초에 true, grabbed 한 번도 non-null 아님.
  - `take: grab 단계에서 taken=true, grabbed 한 번만 반환`.
  - `busy 중 press 무시` (Review Focus 4) — 동작 중 `pressClaw` → false, phase 유지.
  - `박힌 물건은 stuck 번째 누름에 뽑힌다` — stuck 3 item: 1·2번째 사이클은 `tugged`, 3번째 사이클에서 `grabbed`. stuck 2도 같은 방식(2번째).
  - `resetClaw는 즉시 idle`, 그 후 press 가능.
  - `taken인 물건은 대상이 아니다`.
- [ ] **Step 2: 실패 확인** — `node --test src/games/ocean/claw.test.js` → FAIL.
- [ ] **Step 3: 구현**.
- [ ] **Step 4: 통과 확인** → PASS.
- [ ] **Step 5: 커밋** — `feat(ocean): 집게 상태 기계와 대상 선택`

---

### Task 5: 소용돌이 (`vortex.js`)

**Files:**
- Create: `src/games/ocean/vortex.js`
- Test: `src/games/ocean/vortex.test.js`

**Interfaces:**
- Consumes: `Sub`, `Sea.vortices`.
- Produces:
  - `VORTEX = { pull: 9, capture: 3, pullSpeed: 2.5, spinTime: 1.5, spinRate: 9, cooldown: 3 }`
  - `createVortexState(): { phase: 'free'|'spin'|'cooldown', t: 0, vortex: null }`
  - `stepVortex(state, sub, vortices, dt): { captured: Vortex|null, teleported: Vortex|null }`
    - `free`: 가장 가까운 vortex 3D 거리 < `pull`이면 sub 위치를 중심 쪽으로 `pullSpeed·dt·(1 - d/pull)` 만큼 끌어당김. 거리 < `capture`면 `spin` 시작, `captured` 반환.
    - `spin`: sub 위치를 vortex 중심으로 고정, `sub.speed = sub.vy = 0`, `sub.yaw += spinRate·dt`. `spinTime` 경과 시 sub를 `dest`로 옮기고 `yaw = dest.yaw`, `cooldown` 시작, `teleported` 반환.
    - `cooldown`: 흡입 없음, `cooldown`초 뒤 `free`.
  - `isSpinning(state): boolean` — 뷰/입력에서 spin 중 조작 무시용.

- [ ] **Step 1: 실패하는 테스트 작성** — 가짜 vortex 1개(dest 멀리):
  - `멀리 있으면 아무 일 없음`.
  - `pull 안이면 중심으로 가까워진다` (1초 후 거리 감소).
  - `capture 안이면 spin, 1.5초 후 dest로 순간이동` — teleported가 정확히 한 번, sub 위치 = dest.
  - `도착 후 3초간 다시 안 빨림` — dest를 다른 vortex 중심으로 둬도 cooldown 중 captured 없음, 3초 후엔 captured.
- [ ] **Step 2: 실패 확인** → FAIL.
- [ ] **Step 3: 구현**.
- [ ] **Step 4: 통과 확인** → PASS.
- [ ] **Step 5: 커밋** — `feat(ocean): 소용돌이 흡입·순간이동`

---

### Task 6: 수중생물 모델 (`creatures.js`)

**Files:**
- Create: `src/games/ocean/creatures.js`
- Test: `src/games/ocean/creatures.test.js`

**Interfaces:**
- Consumes: `mulberry32` from `../jungle/island.js`; `Sea`, `floorAt`, `zoneAt`, `SURFACE_Y`, `inSecret` from `./seabed.js`.
- Produces:
  - `SPECIES: Record<id, { name, zone, move: 'swim'|'floor'|'hover', speed, count, size }>` — id와 zone·move·count:
    ```
    fish shallow swim 6(떼 하나 = 개체 하나, 뷰에서 물고기 여러 마리) | turtle shallow swim 3 | dolphin shallow swim 2
    crab shallow floor 5 | seahorse shallow hover 4 | octopus mid floor 3 | ray mid swim 3
    shark mid swim 2 | jelly deep hover 8 | angler deep swim 3 | whale deep swim 1
    ```
  - `SPECIES_IDS: string[]`
  - `spawnCreatures(sea, seed): Creature[]` — `{ uid, species, x, y, z, yaw, home: {x,y,z}, state: 'idle'|'avoid'|'follow'|'act', action: null|string, t }`. 해당 zone 안·secret 밖, swim은 바닥+2~수면-2 사이, floor는 바닥 위, hover는 바닥+1~+6. 같은 종은 서로 가까운 무리로(빈 바다 헤매지 않게): 종마다 중심점 하나를 잡고 반경 25m 안에 배치.
  - `stepCreatures(list, ctx: { sub, sea }, dt): void` — 평소 행동(배회는 home 반경 30m 안, floor 종은 바닥 따라 걷기), 잠수함 4m(`AVOID_R`) 안이면 바깥으로 비켜섬, `dolphin`은 잠수함 25m 안이면 잠수함 옆 6m를 따라옴(`follow`), `shark`는 home 중심 반경 20m 원 순찰. 모든 종은 바닥+0.3 이상·수면-1 이하 유지.
  - `pokeCreature(c): { sound: string, action: string }` — 종별 action: `fish:'scatter'`, `turtle:'hide'`, `dolphin:'flip'`, `crab:'claws'`, `seahorse:'curl'`, `octopus:'ink'`, `ray:'soar'`, `shark:'swerve'`, `jelly:'glow'`, `angler:'chomp'`, `whale:'sing'`. `sound`은 species id. state를 `act`로, `t=0`; 행동 시간(`ACT_TIME = 1.6`) 후 idle. `octopus` ink는 행동 동안 잠수함 반대쪽으로 빠르게 이동.
  - 상수 `AVOID_R = 4`, `ACT_TIME = 1.6`.

- [ ] **Step 1: 실패하는 테스트 작성** (seed 1)
  - `종별 개수와 구역이 맞다` — count 일치, `zoneAt`이 SPECIES zone과 일치, secret 밖.
  - `60초 동안 맵 안·바닥 위·수면 아래에 머문다` — 잠수함 고정, 매 프레임 확인.
  - `잠수함이 다가가면 비켜선다` — 거북 1마리 옆 2m에 잠수함 → 1초 후 거리 ≥ 3.5.
  - `돌고래는 따라온다` — 잠수함을 돌고래에서 20m 떨어뜨리고 매 프레임 잠수함을 직선 이동(3m/s) 10초 → 마지막 거리 < 12.
  - `상어는 잠수함 3m 안으로 들어오지 않는다` — 상어 순찰 경로 위에 잠수함 두고 30초.
  - `톡하면 종별 행동, 1.6초 후 idle` — 11종 각각 action 표 일치.
- [ ] **Step 2: 실패 확인** → FAIL.
- [ ] **Step 3: 구현**.
- [ ] **Step 4: 통과 확인** → PASS.
- [ ] **Step 5: 커밋** — `feat(ocean): 수중생물 11종 스폰·행동 모델`

---

### Task 7: 잠수함 블록 데이터 (`subBricks.js`)

**Files:**
- Create: `src/games/ocean/subBricks.js`
- Test: `src/games/ocean/subBricks.test.js`

**Interfaces:**
- Consumes: `STUD`, `PLATE` from `../jungle/carBricks.js`. 블록 형식은 `jungle/carBricks.js`와 동일(`{x,y,z,w,h,d,color, rotX?, rotY?, shape?, slope?}`, x·z 스터드, y 플레이트, x 왼쪽 +, z 뒤 0 → 앞 +).
- Produces:
  - `SUB_COLORS = { sandBlue: '#6d8eb0', blue: '#0055bf', yellow: '#f2cd37', lightGray: '#a0a5a9', darkGray: '#6c6e68', black: '#1b2a34', white: '#f4f4f4', orange: '#fe8a18', transYellow: '#f5e663' }` — hex 문자열이라 `brickMaterial(hex)`로 그대로 사용.
  - `SUB_BRICKS: Brick[]` — 몸체(회청색), 위 흰 탱크, 노란 꼬리 날개 등 각진 부품.
  - `SUB_ROUND` — 둥근 부품을 three 기본 도형으로 만들 정보(순수 데이터): `{ dome: {x,y,z,r}, sideDucts: [{x,y,z,r,len}×2], rearDuct: {x,y,z,r,len}, pipes: [{points: [[x,y,z],...], r}], lights: [{x,y,z,r,color}×6], props: [{x,y,z,r,blades}×3], clawMount: {x,y,z} }` (단위는 스터드/플레이트, 사진 5425~5430 기준 비율).
  - `SUB_ORIGIN = { x, y, z }` — 몸체 중심(뷰에서 이 점이 `sub.x/y/z`).
- 사진 대조: 앞 돔은 몸체 폭의 약 60%, 노란 파이프 범퍼가 돔 위·양옆을 ㄷ자로 감쌈, 범퍼 앞 아래에 라이트 4개(노랑 테두리+주황 중심), 범퍼 양끝 노란 투명 원형 2개, 옆 덕트는 몸체 중간 높이, 뒤 덕트는 7날.

- [ ] **Step 1: 실패하는 테스트 작성** — `모든 블록 크기 > 0, color는 SUB_COLORS 값`, `좌우 대칭 부품(sideDucts, 범퍼 양끝 라이트)은 x가 부호만 반대`, `props 3개, 뒤 프로펠러 blades === 7`, `lights 6개`.
- [ ] **Step 2: 실패 확인** → FAIL.
- [ ] **Step 3: 데이터 작성** (사진을 열어 보며 배치. 사진은 `asset/lego_submarine_photos.zip`을 임시 폴더에 풀어 확인; 빌드에 넣지 않는다).
- [ ] **Step 4: 통과 확인** → PASS.
- [ ] **Step 5: 커밋** — `feat(ocean): 진이 SUB86 잠수함 블록 데이터`

---

### Task 8: 바다 화면 골격 — 월드 렌더 + mount/unmount + 허브 등록 + 하네스

**Files:**
- Create: `src/games/ocean/world.js`, `src/games/ocean/index.js`, `dev/ocean.html`, `dev/oceanScripts.js`
- Modify: `src/games/registry.js` (jungle 항목 뒤에 ocean 항목 + `oceanCover` 함수), `src/styles.css` (끝에 `.ocean-*` 섹션)

**Interfaces:**
- Consumes: `generateSeabed`, `floorAt`, `WORLD_SIZE`, `GRID`, `SURFACE_Y` (Task 2); `ambienceAt` (Task 2); `disposeScene` from `../jungle/index.js` (또는 같은 내용의 로컬 함수 — 스펙 4절 허용); `createQualityMonitor` from `../jungle/quality.js`; `createLoop`, `createMuteButton`, `resumeAudio`.
- Produces:
  - `buildWorld(sea, renderer): { scene, update(camPos: Vector3, subDepth: number, dt, light: boolean), dispose() }` — 지형 메시(깊이별 정점색: 얕음 밝은 모래 `#f2e3b3` → 중간 `#8aa0a8` → 깊음 `#2b3442`), 산호 인스턴싱(구·원뿔·원통 변형 5종, 밝은 색 hue 사용), 해초 인스턴싱(정점 셰이더 `onBeforeCompile`로 흔들림 — 어려우면 흔들림 생략 가능), 바위·아치(solids 구를 거친 IcosahedronGeometry로), 수면(y=0 아래에서 보이는 BackSide 평면 + 캔버스 물결 텍스처 offset 애니메이션), 얕은 곳 빛줄기(가산 혼합 반투명 원뿔 몇 개, `rays` 값으로 투명도). `update`에서 `ambienceAt(-camPos.y)`로 `scene.fog`(FogExp2)·`scene.background`·HemisphereLight 강도 설정.
  - `index.js`의 `mount(container)` — 정글 `index.js` 구조를 따름: `.game-screen` / `.game-topbar`(← 허브, spacer, ⓘ, 음소거) / `.game-stage` / `.game-hint`. 이 태스크에서는 잠수함 대신 **카메라만** spawn에 두고 천천히 회전(골격 확인용). Task 9에서 교체.
  - DEV 훅: `if (import.meta.env?.DEV) window.__ocean = { sea, frame: update, camera, ... }` (이후 태스크가 필드 추가).
  - 레지스트리: `{ id: 'ocean', title: '해저 탐험', desc: '잠수함으로 바닷속 보물을 캐자.', tagline: '진이 잠수함을 타고 산호초부터 깊은 협곡까지, 집게로 보물을 캐며 바닷속을 탐험하세요.', tags: ['탐험', '3D', '터치'], accent: '#1fa2c9', cover: oceanCover, load: () => import('./ocean/index.js') }`.
  - `oceanCover(uid)`: SVG 문자열(위 하늘색→아래 남색 그라데이션, 산호, 노란 범퍼+파란 덕트+투명 돔 잠수함 실루엣, 아래로 내려온 집게). `jungleCover`와 같은 형식, gradient id에 uid 접미사.
  - `dev/ocean.html`: `dev/jungle.html` 복사본에서 import 경로만 `../src/games/ocean/index.js`, 훅 `window.__ocean`, `?remount=N`, `?script=` → `./oceanScripts.js`. 쇼룸(`?view=`)은 넣지 않는다.

- [ ] **Step 1: world.js·index.js·registry·CSS·하네스 작성**.
- [ ] **Step 2: 테스트·빌드** — `npm test` PASS, `npm run build` 성공(ocean 청크 생성, 허브 청크에 three 없음: `dist/assets/index-*.js`에 `WebGLRenderer` 문자열이 없음을 `grep -L`로 확인).
- [ ] **Step 3: 화면 확인** — `npx vite --port 5199` 백그라운드 실행 후 `dev/shot.sh`와 같은 방식으로(경로만 `dev/ocean.html`) 캡처: 얕은 곳 위치 1장, 카메라를 깊은 곳(`__ocean.camera.position.y = -60`)으로 옮긴 스크립트 1장. 기대: 얕은 곳은 밝은 하늘색·산호가 보임, 깊은 곳은 어두운 남색.
- [ ] **Step 4: 누수 확인** — `dev/ocean.html?remount=5` 캡처 시 콘솔 `REMOUNT_OK 5 children 0`(헤드리스 `--enable-logging=stderr`로 확인) (Review Focus 1).
- [ ] **Step 5: 커밋** — `feat(ocean): 바닷속 월드 렌더와 허브 등록`

---

### Task 9: 잠수함 모델 + 조작 + 카메라 + 라이트

**Files:**
- Create: `src/games/ocean/models/sub.js`
- Modify: `src/games/ocean/index.js`, `src/styles.css`, `dev/oceanScripts.js`

**Interfaces:**
- Consumes: `SUB_BRICKS`, `SUB_ROUND`, `SUB_ORIGIN`, `SUB_COLORS` (Task 7); `buildBrickGroup`, `brickMaterial`, `disposeBrickCache` from `../jungle/models/brick.js`; `createSub`, `stepSub`, `SUB` (Task 3); `DARK_DEPTH` (Task 2).
- Produces:
  - `buildSub(): { group, body, props: Object3D[3], claw: { arm, jawL, jawR, tip: Object3D }, lightMeshes: Mesh[], spot: SpotLight, beam: Mesh }` — 투명 돔은 로컬 `MeshStandardMaterial({ transparent, opacity: 0.3, depthWrite: false })`.
  - `updateSubModel(model, sub, time, { extent: 0..1, jaw: 0..1, light: boolean })` — 위치·yaw·tilt 반영, 무입력 시 살짝 둥둥(±0.05m, 시각만), 프로펠러 회전(`propSpin`), 집게 팔 `extent`만큼 아래로 늘어남(최대 `CLAW.reach` 6m — 팔 길이 스케일 또는 텔레스코픽 2단), `jaw` 0 열림 1 닫힘, 라이트 메시 emissive on/off, `spot.intensity` 0 / 80(range 40, angle 0.5, 그림자 없음), `beam`(가산 반투명 원뿔) 표시.
- 조작 DOM(스펙 5.3 그대로):
  - 좌하단 `.ocean-pad.ocean-pad-left` 십자: `up ⤒ 올라가기`, `left ◀`, `right ▶`, `down ⤓ 내려가기` (CSS grid 3×3 십자 배치).
  - 우하단 `.ocean-pad.ocean-pad-right`: 큰 `🦀`(`.ocean-claw`, 위), `▲ 앞으로`(`.ocean-fwd`), `▼ 뒤로`.
  - 상단 바: `💡`(`.ocean-light`, `aria-pressed` 토글), `📖 N`(Task 10), ⓘ, 음소거.
  - 이동 버튼은 정글과 같은 `btnOn/btnOff` + `setPointerCapture` + `lostpointercapture` + `contextmenu` 방지. 🦀·💡는 pointerdown 한 번 = 한 번 동작.
  - 키보드: `ArrowLeft/A`→left, `ArrowRight/D`→right, `ArrowUp`→fwd, `ArrowDown`→back, `KeyW/PageUp`→up, `KeyS/PageDown`→down, `Space`→집게(반복 무시), `KeyL`→라이트.
  - `releaseAll`을 `blur`와 `visibilitychange(hidden)`에 연결 (Review Focus 5).
  - 아이폰 가로 화면(`@media (max-height: 500px)` 등 정글 CSS의 작은 화면 규칙 참고)에서 버튼이 겹치지 않게.
- 입력 → `stepSub` 입력: `turn = left - right`, `move = fwd - back`, `lift = up - down`.
- 카메라: 잠수함 뒤 8m·위 3m에서 yaw를 부드럽게 따라감, 드래그 회전·2초 후 복귀(정글 코드 패턴 재사용), 카메라 y는 `floorAt+1.5` 이상 `SURFACE_Y-0.3` 이하.
- 라이트 힌트: 깊이(`-sub.y`)가 처음 `DARK_DEPTH` 이상이 되고 라이트가 꺼져 있으면 💡에 `.ocean-blink` 클래스(CSS 깜빡임), 라이트를 켜거나 얕아지면 제거.
- `oceanScripts.js` 시나리오: `drive&turn=..&move=..&lift=..&t=..`(입력 주입), `place&at=shallow|mid|deep|secret|arch`(잠수함을 해당 장소로), `light=1`, `blur`(버튼 누른 상태에서 blur 이벤트 후 1초간 위치 변화 없음을 콘솔에 `BLUR_OK`).

- [ ] **Step 1: 모델·조작·카메라·라이트 구현**.
- [ ] **Step 2: `npm test`, `npm run build`** → 통과.
- [ ] **Step 3: 화면 확인(캡처)** — (a) spawn 정지 화면: 사진과 비교해 돔·노란 범퍼·파란 덕트·라이트 4개가 보임, (b) `place&at=deep` 라이트 끔/켬 2장: 켠 쪽이 앞이 확실히 밝고 💡 깜빡임 클래스 존재, (c) `drive&move=1&lift=1&t=3` 후 수면 아래에서 멈춤, (d) `?script=blur` 콘솔 `BLUR_OK`.
- [ ] **Step 4: 커밋** — `feat(ocean): 잠수함 모델·십자 조작·카메라·라이트`

---

### Task 10: 수집품 + 집게 연결 + 도감 패널

**Files:**
- Create: `src/games/ocean/models/items.js`
- Modify: `src/games/ocean/index.js`, `src/styles.css`, `dev/oceanScripts.js`

**Interfaces:**
- Consumes: `Sea.items`, `PICKUPS`, `KINDS`, `loadCollection`, `saveCollection`, `addFinds`, `totalCount`, `foundKinds` (Task 1); `createClaw`, `pressClaw`, `stepClaw`, `findTarget`, `clawExtent`, `resetClaw`, `CLAW` (Task 4).
- Produces:
  - `buildItems(items): { group, update(time, target: {item, hint}|null, light: boolean), remove(item), wiggle(item), dispose() }` — 종류별 블록풍 작은 모델(조개·불가사리·소라·돌·산호가지·유리조각·닻·병·상자·크리스털·왕관·항아리). 강조: 대상(`hint:false`)은 밝은 노랑 외곽(살짝 큰 BackSide 메시) + 깜빡임, `hint:true`는 희미한 반짝임. `glow` 종류(crystal)는 항상 emissive. `needsLight` 종류는 라이트 꺼진 깊은 곳에서 거의 안 보이게(material 색이 어둡게 — 별도 처리 없이 조명으로 자연스럽게 되면 그대로).
  - 집게 흐름(index.js): 🦀 → `pressClaw`; 매 프레임 `stepClaw` → `tugged`면 `items.wiggle` + 기계음, `grabbed`면 집게 끝에 물건 붙여 올림 → `done` 시 `items.remove`, `addFinds(col, PICKUPS[type].yields)`, `saveCollection`, 화면 위 도감 버튼으로 날아가는 이모지 DOM 애니메이션(`.ocean-fly`, 0.6초), chest는 이모지 여러 개가 퍼졌다 날아감. `newKinds` 있으면 상단 가운데 토스트 "새로 발견! 🦪 진주" 2초.
  - 도감 패널 `.ocean-book`(정글 `.jungle-credits` 패널 패턴): KINDS를 구역별 3줄 격자로, 찾은 종류는 이모지+이름+`×개수`, 못 찾은 종류는 회색 실루엣 `?`. 상단에 `찾은 종류 n / 14`. 닫기 버튼. 열려 있어도 게임은 계속(일시정지 없음).
- `oceanScripts.js`: `grab&type=chest`(그 종류 하나 앞 위로 잠수함 이동 후 🦀 반복 → 콘솔 `GRAB_OK <type> <count>`), `book`(도감 열기).

- [ ] **Step 1: 구현**.
- [ ] **Step 2: `npm test`, `npm run build`** → 통과.
- [ ] **Step 3: 확인** — `?script=grab&type=shell`, `grab&type=chest`(3번 눌러 뽑히고 coin 3·gem 2 증가), `grab&type=crystal` 콘솔 확인 + 캡처(대상 강조, 집게 내려간 순간). 이어서 같은 브라우저 프로필 없이 새로 열면 localStorage가 비므로, 스크립트 안에서 `loadCollection()`을 다시 불러 저장 반영을 확인(`SAVE_OK`).
- [ ] **Step 4: 커밋** — `feat(ocean): 집게로 수집품 캐기와 도감`

---

### Task 11: 소용돌이 뷰 + 연결

**Files:**
- Modify: `src/games/ocean/world.js` (또는 index.js 내부 헬퍼), `src/games/ocean/index.js`, `dev/oceanScripts.js`

**Interfaces:**
- Consumes: `createVortexState`, `stepVortex`, `isSpinning`, `VORTEX` (Task 5); `resetClaw` (Task 4).
- Produces: 소용돌이 시각(회전하는 반투명 나선 리본 2~3겹 + 위로 오르는 거품 파티클, 높이 8m·반경 3~5m), spin 중 조작 입력 무시, `teleported` 시 화면 전체 `.ocean-bubbles` 오버레이 0.5초 페이드 인/아웃 + 카메라 스냅 + `resetClaw`(집게가 들고 있던 물건이 있으면 수집 처리 후 리셋 — `grabbed` 이후 단계면 수집 완료로 간주) (Review Focus 4).
- `oceanScripts.js`: `vortex&i=2`(secret으로 가는 소용돌이 앞에 두고 전진 → 콘솔 `SECRET_IN`, 그 안의 소용돌이로 → `SECRET_OUT`).

- [ ] **Step 1: 구현**.
- [ ] **Step 2: `npm test`, `npm run build`** → 통과.
- [ ] **Step 3: 확인** — `?script=vortex&i=2` 콘솔 `SECRET_IN`, `SECRET_OUT` + secret 안 캡처 1장(벽에 둘러싸인 구덩이, 보물 보임).
- [ ] **Step 4: 커밋** — `feat(ocean): 소용돌이와 비밀 장소 이동`

---

### Task 12: 수중생물 모델 + 탭 반응

**Files:**
- Create: `src/games/ocean/models/creatures.js`
- Modify: `src/games/ocean/index.js`, `dev/oceanScripts.js`

**Interfaces:**
- Consumes: `spawnCreatures`, `stepCreatures`, `pokeCreature`, `SPECIES` (Task 6); `buildBrickGroup` (블록풍).
- Produces:
  - `buildCreature(speciesId): { group, parts: Record<string,Object3D>, hitRadius: number }` — 블록 스타일(정글 `models/animals.js` 손맛). `fish`는 그룹 안에 작은 열대어 12마리(주황·노랑·파랑 줄무늬)가 각자 오프셋으로 무리 짓기. `jelly`·`angler` 등불은 emissive(라이트 없이도 보임). `whale`은 길이 약 14m.
  - `animateCreature(model, c, time, dt)` — 헤엄(꼬리·지느러미 흔들기), 게 옆걸음, 가오리 날갯짓, 그리고 action별: `scatter`(무리 퍼졌다 복귀), `hide`(머리·다리 등껍질 속으로), `flip`(한 바퀴 회전), `claws`(집게 들기), `curl`(꼬리 말기), `ink`(검은 구름 파티클 — index의 파티클 사용), `soar`(상승+큰 날갯짓), `swerve`(급회전), `glow`(emissive 증가), `chomp`(입 벌림), `sing`(몸 천천히 굽힘).
  - 탭: 정글 `tapAt` 패턴(레이와 `parts.body` 월드 위치 거리 ≤ `hitRadius`) → `pokeCreature` → `playCreature(sound)`(Task 13, 이 태스크에서는 호출 자리만) + 애니메이션.
  - 보이는 거리 컷: 잠수함에서 120m 밖이면 `visible=false`.
- `oceanScripts.js`: `visit&sp=<id>`(그 생물 10m 앞으로), `tap&sp=<id>`(visit 후 탭 → 콘솔 `TAP <id> <action>`).

- [ ] **Step 1: 구현**.
- [ ] **Step 2: `npm test`, `npm run build`** → 통과.
- [ ] **Step 3: 확인** — 11종 각각 `visit` 캡처(알아볼 수 있는지), `tap&sp=octopus`, `tap&sp=dolphin` 콘솔 확인.
- [ ] **Step 4: 커밋** — `feat(ocean): 수중생물 11종 모델과 톡 반응`

---

### Task 13: 소리

**Files:**
- Create: `src/games/ocean/sounds.js`, `src/games/ocean/sounds/CREDITS.md`, `src/games/ocean/sounds/dolphin.mp3`, `src/games/ocean/sounds/whale.mp3`
- Modify: `src/games/ocean/index.js` (ⓘ 출처 패널 = 정글 `.jungle-credits` 패턴, 소리 호출 연결)

**Interfaces:**
- Consumes: `getAudioContext`, `isMuted` from `../../engine/audio.js`.
- Produces (정글 `sounds.js`와 같은 구조·안전장치: 컨텍스트 없으면 no-op, 파일 실패 시 해당 소리만 무음, Safari 콜백형 decode):
  - `CREDITS: Array<[이름, 작성자, 라이선스]>`
  - `loadCreatureSounds(): Promise<void>` — dolphin, whale.
  - `playCreature(speciesId)` — 녹음 있으면 재생, 없으면 종별 합성(뽀글/휙/찰랑: 짧은 사인 스윕·노이즈 버스트).
  - `createSeaSound(): { update({ speed, lift, depth }, dt), silence(), stop() }` — 물속 앰비언트(저역 필터 노이즈 + 가끔 거품), 깊을수록 낮고 조용, 프로펠러 모터음(속도 따라 높낮이).
  - `playClaw(kind: 'extend'|'clack'|'tug')`, `playCollect(isNew: boolean)`, `playVortex()`.
- 녹음 확보: Wikimedia Commons에서 CC0/CC BY/CC BY-SA 돌고래·고래(혹등고래) 녹음을 찾아 2~4초로 잘라 mp3(정글과 같은 처리). 출처를 `CREDITS.md`·`CREDITS`에 기록. **웹 접근이 안 되거나 라이선스가 확인되지 않으면 녹음 없이 합성으로 대체하고 사용자에게 보고**(완료라 하지 말 것).

- [ ] **Step 1: 녹음 확보·가공** (또는 대체 결정 기록).
- [ ] **Step 2: sounds.js 구현·연결** — unmount에서 `seaSound.stop()`, visibility hidden에서 `silence()`.
- [ ] **Step 3: `npm test`, `npm run build`** → 통과, `dist/`에 mp3 포함 확인.
- [ ] **Step 4: 확인** — 헤드리스는 소리 확인 불가 → 하네스 콘솔에서 `loadedSounds()` 결과에 dolphin·whale 존재 확인. 실제 청취는 사용자 확인 항목으로 보고.
- [ ] **Step 5: 커밋** — `feat(ocean): 바닷속 소리와 생물 울음`

---

### Task 14: 마무리 검증 + 문서

**Files:**
- Modify: `CLAUDE.md` (Architecture에 "참조 구현: 해저 탐험(`src/games/ocean/`)" 섹션 추가 — 모듈 목록, 좌표(수면 y=0), 조작, 정글 부품 import 관계, 정리 필수 항목, 테스트 위치 목록에 `src/games/ocean/` 추가, 하네스 `dev/ocean.html`)

- [ ] **Step 1: 전체 검증**
  - `npm test` → 전부 PASS (출력 붙여 보고).
  - `npm run build` → 성공, 허브 청크에 three 없음.
  - `dev/ocean.html?remount=5` → `REMOUNT_OK 5 children 0` (Review Focus 1).
  - 스펙 8절 완료 기준을 하나씩 하네스 스크립트/캡처로 확인: 세 구역 이동, 라이트 차이, 구역별 수집·저장 유지, 소용돌이 비밀 장소 왕복, 11종 탭.
  - 성능: 헤드리스는 의미 없음 → 아이패드 실기기 60fps는 **미확인**으로 보고.
- [ ] **Step 2: CLAUDE.md 갱신**.
- [ ] **Step 3: 커밋** — `docs: CLAUDE.md에 해저 탐험 참조 구현 추가`
- [ ] **Step 4: 사용자에게 보고** — 실기기(아이패드 Safari) 확인 방법(`npm run dev -- --host`) 안내, 미확인 항목(실기기 성능·소리 청취) 명시, 푸시 여부 질문.
