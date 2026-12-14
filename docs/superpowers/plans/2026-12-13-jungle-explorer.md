# 정글 탐험 (Jungle Explorer) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 진이가 만든 블록 차를 몰고 매번 새로 생성되는 3D 정글 섬을 돌아다니며 동물 10종을 구경하고(접근 반응), 터치하면 실제 녹음 울음소리+고유 행동, 일부는 차에 태우고, 경적으로 주변 동물을 부르는 iPad용 탐험 게임을 허브에 추가한다.

**Architecture:** 순수 모델(`island.js` 지형 생성, `car.js` 아케이드 차 물리, `animals.js` 동물 상태 머신, `carBricks.js` 차 블록 데이터)은 three.js를 모르고 `node:test`로 단위 테스트한다. 뷰(`world.js`, `models/*.js`, `index.js`)가 three.js로 렌더링·입력·카메라를 연결한다. 소리(`sounds.js`)는 기존 `engine/audio.js`의 AudioContext·음소거 상태를 공유한다.

**Tech Stack:** Vanilla JS(ESM), three.js(신규 의존성, 동적 import로 이 게임에서만 로드), Vite 5, Node 내장 테스트 러너(`node --test`, Node v26), Web Audio API.

**Spec:** `docs/superpowers/specs/2026-12-13-jungle-explorer-design.md` (반드시 함께 읽을 것). 차 참고 사진: `asset/lego_truck_1.jpg`~`lego_truck_5.jpg`.

## Global Constraints

- 게임 계약: `src/games/jungle/index.js`가 `mount(container)` export → `unmount()` 반환. unmount에서 RAF 정지, three.js geometry/material/texture `dispose`, `renderer.dispose()` + `renderer.forceContextLoss()`, window/canvas 리스너 해제, 엔진음 정지.
- 새 런타임 의존성은 `three` 하나만. 테스트는 Node 내장 `node:test`(devDependency 추가 없음).
- 순수 모듈(`island.js`, `car.js`, `animals.js`, `carBricks.js`)은 `three`를 import하지 않는다. 벡터는 `{x,y,z}` 또는 숫자.
- 입력은 Pointer Events만(마우스/터치 분기 금지). 게임 캔버스 `touch-action: none`, safe-area 여백(`--safe-*`) 반영.
- 대상 기기: iPad Air 5세대(M1) Safari, 60fps 기준. pixelRatio 최대 2.
- 금지: 점수, 아이템, 제한시간, 경쟁, 게임오버, 체력, 동물 도감/수집 개수 표시, 동물 이름 말풍선, 낮/밤·날씨.
- 상표 문구 금지: 게임 내 텍스트·스터드에 브랜드명/로고 없음. "블록"이라고만 부른다.
- 사진은 텍스처로 쓰지 않으며 빌드에 포함하지 않는다(`asset/`은 참고용).
- 동물 울음소리는 실제 녹음, 라이선스 CC0 우선·CC-BY 허용(출처 표기). `src/games/jungle/sounds/CREDITS.md`에 기록. 못 구한 동물은 그 동물다운 효과음으로 대체(무음 금지).
- 좌표계(전 모듈 공통): 단위 m, 섬 중심 원점, 지면 x–z 평면, +y 위. 방향각 `yaw`의 전방 벡터 = `(sin yaw, cos yaw)` (x, z). 오른쪽 = `yaw - π/2`.

## Review Focus

1. **게임을 여러 번 들어갔다 나오기** — Safari는 WebGL 컨텍스트 수에 한도가 있어 dispose 누락 시 몇 번 만에 검은 화면. 허브↔게임 20회 왕복 후에도 정상 렌더 기대. → Task 8 Step 6.
2. **멀티터치 동시 입력** — 조이스틱을 누른 채 다른 손가락으로 동물 탭/카메라 드래그. 각 포인터를 `pointerId`로 분리 추적해 서로 간섭 없어야 함. → Task 8 Step 6.
3. **앱 전환/탭 백그라운드 후 복귀** — 거대한 dt로 차가 순간이동·벽 통과하면 안 됨. → Task 3 테스트 `clamps huge dt`.
4. **나쁜 시드** — 어떤 시드에서도 섬에 언덕·연못·들판·숲이 있고 시작 위치가 평평한 육지여야 함(아니면 물에서 시작/동물 없음). → Task 2 200-시드 테스트, Task 4 100-시드 테스트.
5. **소리 실패/음소거/첫 제스처 전** — 파일 로드 실패나 오디오 잠금 상태에서도 게임은 조용히 정상 동작. → Task 9 Step 5.

---

## File Structure

```
src/games/jungle/
  index.js          뷰 진입점: DOM(topbar/stage/hint/조이스틱/경적), three 렌더러·카메라, 입력, 루프, mount/unmount
  world.js          three: 지형 메시·물·하늘·안개·조명·그림자, 나무/바위 인스턴싱, dispose
  island.js         순수: 시드 RNG, 섬 높이맵·지형 타입·연못·봉우리·시작점·나무/바위 배치, heightAt/typeAt/normalAt
  car.js            순수: 조이스틱→목표 방향, 아케이드 차 물리 stepCar
  carBricks.js      순수 데이터: 차 블록 목록·팔레트·바퀴·탑승 앵커
  animals.js        순수: 10종 정의, 스폰, 상태 머신, 찌르기(poke)/경적/탑승 슬롯
  sounds.js         녹음 로드·재생, 합성 엔진음/물보라/경적
  models/car.js     three: carBricks → 메시(스터드 인스턴싱, 플라스틱 재질), 바퀴 회전/서스펜션 갱신
  models/animals.js three: 10종 블록 모델(애니메이션용 파츠) + animateAnimal
  models/brick.js   three: 공용 블록 박스/스터드 지오메트리·재질 캐시
  sounds/*.mp3      녹음 파일, CREDITS.md
  *.test.js         node:test 단위 테스트
src/engine/audio.js 수정: getAudioContext() export 추가
src/games/registry.js 수정: jungle 항목 + jungleCover SVG
src/styles.css      수정: .jungle-joystick, .jungle-horn
package.json        수정: three 의존성, "test" 스크립트
CLAUDE.md, DEVLOG.md 수정: 참조 구현/작업 기록
```

---

### Task 1: 뼈대 — three 설치, 테스트 러너, 레지스트리, 빈 3D 씬

**Files:**
- Modify: `package.json`, `src/games/registry.js`
- Create: `src/games/jungle/index.js`, `src/games/jungle/smoke.test.js`

**Interfaces:**
- Produces: `mount(container) => unmount` (이후 Task 8에서 확장), registry 항목 `{ id: 'jungle', title: '정글 탐험', desc: '블록 차로 정글 섬의 동물을 만나자.', tagline: '진이가 만든 블록 차를 몰고 언덕과 들판을 넘어, 정글 섬의 동물 친구들을 만나 보세요.', tags: ['탐험', '3D', '터치'], accent: '#7cc242', cover: jungleCover, load: () => import('./jungle/index.js') }`

- [ ] **Step 1:** `npm install three` 실행, `package.json` scripts에 `"test": "node --test \"src/**/*.test.js\""` 추가.
- [ ] **Step 2: smoke test** — `smoke.test.js`: `import test from 'node:test'; import assert from 'node:assert/strict'; test('node test runner works', () => assert.equal(1 + 1, 2));` → `npm test` PASS 확인.
- [ ] **Step 3:** `index.js`에 tictactoe와 같은 껍데기(`game-screen` > `game-topbar`[← 허브, spacer, 음소거] + `game-stage` + `game-hint`)를 만들고, stage에 `THREE.WebGLRenderer({antialias:true})` 캔버스, 하늘색 배경, 초록 평면 1개, 카메라를 둔다. `ResizeObserver`로 renderer 크기·camera.aspect 갱신, pixelRatio `Math.min(devicePixelRatio, 2)`. three는 `import * as THREE from 'three'`(이 파일은 동적 import되므로 자동 코드 스플리팅). unmount에서 Global Constraints의 정리를 모두 수행.
- [ ] **Step 4:** registry에 위 항목과 `jungleCover(uid)` SVG(400×240: 초록 언덕 실루엣 + 연두 운전석·하늘색 짐칸·회색 격자 지붕·큰 검은 바퀴의 블록 차 + 야자수 1~2그루) 추가. 배틀 아레나 주석 블록 위에 넣는다.
- [ ] **Step 5: 검증** — `npm run build` 성공, `dist/assets/`에 three가 별도 청크로 분리(허브 진입 청크에 three 없음). `npm run dev` → 허브에 카드 표시, 들어가면 초록 평면, 뒤로 가면 에러 없음.
- [ ] **Step 6: Commit** — `feat: 정글 탐험 뼈대 - three.js 의존성, node 테스트 러너, 레지스트리 카드`

---

### Task 2: 섬 생성 (`island.js`)

**Files:**
- Create: `src/games/jungle/island.js`, `src/games/jungle/island.test.js`

**Interfaces:**
- Produces:
  - `export const T = { DEEP:0, SHALLOW:1, BEACH:2, FIELD:3, FOREST:4, HILL:5, POND:6 }`
  - `export const WORLD_SIZE = 400` (x,z ∈ [-200, 200]), `export const GRID = 201` (2m 간격), `export const SEA_LEVEL = 0`
  - `export function mulberry32(seed: number): () => number` — [0,1) 균등
  - `export function generateIsland(seed: number): Island`
    `Island = { seed, heights: Float32Array(GRID*GRID), types: Uint8Array(GRID*GRID), ponds: [{x,z,r}], peaks: [{x,z,h}], spawn: {x,z,yaw}, trees: [{x,z,r,kind:'palm'|'broad'|'bush'}], rocks: [{x,z,r}] }`
  - `export function heightAt(island, x, z): number` — 격자 bilinear, 범위 밖은 `-6`
  - `export function typeAt(island, x, z): number` — 최근접 격자 타입, 범위 밖은 `T.DEEP`
  - `export function normalAt(island, x, z): {x,y,z}` — 단위 법선(중앙 차분)
  - `export const TREE_GAP = 3.0`

생성 방법(빌더 재량 범위: 노이즈 구현·세부 계수): 시드 기반 value/simplex 노이즈 fBm + 중심에서의 거리 방사형 감쇠로 섬 모양(해안선 반경 약 150~175m, 노이즈로 들쭉날쭉). 고도 `<-1.2` DEEP, `<0` SHALLOW, `<1.0` BEACH. 육지는 고도·별도 "습도" 노이즈로 FIELD/FOREST, 고도 `≥12` HILL. 봉우리 2~4개를 가우시안 융기로 보장(최고 높이 18~30m). 연못 1~2개는 내륙 평지에 원형으로 파서(바닥 −1.0, 반경 10~16m) POND로 표시. 시작점은 섬 중심 60m 안의 평평한 FIELD 셀. 나무: FOREST에 촘촘히, FIELD에 드문드문, 서로 `거리 ≥ r1 + r2 + TREE_GAP`(차가 지나갈 틈). 연못·해변·시작점 반경 8m에는 나무·바위 없음.

- [ ] **Step 1: 실패하는 테스트 작성** (`island.test.js`)
  - `deterministic per seed`: `generateIsland(7).heights`와 재호출 결과가 원소별 동일, `generateIsland(8)`과는 다름.
  - `200 seeds are well-formed` (seed 1..200 각각):
    - `x`, `z` 중 하나라도 `|·| ≥ 190`인 경계 격자는 `heightAt < SEA_LEVEL`이고 `typeAt === T.DEEP`.
    - `typeAt(spawn) === T.FIELD`, `normalAt(spawn).y > 0.95`.
    - `peaks.length ≥ 1`, `max(peaks.h) ≥ 18`.
    - `ponds.length ≥ 1`, 각 연못 중심 `typeAt === T.POND`.
    - 육지(BEACH 이상, POND 제외) 셀 중 FIELD 비율 ≥ 0.15, FOREST 비율 ≥ 0.15.
    - 모든 나무 쌍 `dist ≥ r1 + r2 + TREE_GAP`; 모든 나무 위치 타입 ∈ {FIELD, FOREST, HILL}; 시작점에서 8m 안에 나무·바위 없음.
  - `heightAt interpolates`: 인접 두 격자점 사이 중점의 값이 두 값 사이.
- [ ] **Step 2:** `npm test` → FAIL(모듈 없음).
- [ ] **Step 3:** 위 Interfaces대로 `island.js` 구현.
- [ ] **Step 4:** `npm test` → PASS (200시드 테스트가 10초 이내).
- [ ] **Step 5: Commit** — `feat: 정글 탐험 섬 생성 모델(높이맵·지형 타입·연못·나무 배치)`

---

### Task 3: 차 물리와 조이스틱 매핑 (`car.js`)

**Files:**
- Create: `src/games/jungle/car.js`, `src/games/jungle/car.test.js`

**Interfaces:**
- Consumes: `T` from `island.js` (타입 상수만)
- Produces:
  - `export const CAR = { maxSpeed: 14, accel: 8, decel: 6, turnRate: 1.8, radius: 2.0, wheelRadius: 0.55, wheelBase: 2.6, track: 1.9 }`
  - `export function stickToYaw(stick: {x,y}, camYaw: number): number|null` — `x` 오른쪽+, `y` 위+, 길이 < 0.15면 `null`. 결과 = `camYaw - atan2(x, y)` (정규화 −π..π).
  - `export function createCar(spawn: {x,z,yaw}): Car` — `Car = {x,z,y,yaw,speed,pitch,roll,wheelSpin,bounce,stuckTime,inWater}`
  - `export function stepCar(car, input: {targetYaw: number|null, throttle: number}, world: {heightAt(x,z), typeAt(x,z), obstacles: [{x,z,r}]}, dt): {bump:boolean, splash:boolean, recovered:boolean}`

규칙(spec 6절 "아케이드식"의 수치화):
- `dt = min(dt, 0.05)`.
- `targetYaw`가 있으면 최단 각도로 `turnRate`만큼 회전. 목표와 차이가 90° 넘으면 목표 속도에 `max(0.3, cos(diff))` 배.
- 목표 속도 = `throttle * maxSpeed * slopeFactor`. `grade` = 전방 1m 높이 변화, `slopeFactor = clamp(1 - grade*1.5, 0.25, 1.6)`. 속도는 `accel`/`decel`로 목표에 수렴. 후진 없음(speed ≥ 0).
- 다음 위치 타입이 `SHALLOW` 또는 `POND`면 속도 상한 `maxSpeed*0.35`, `inWater=true`, 물 진입 프레임에 `splash=true`. `DEEP`이면 이동하지 않고 `speed=0`.
- 장애물(원) 겹치면 밖으로 밀어내고 `speed *= 0.3`, `bump=true`.
- `y`, `pitch`, `roll`은 네 바퀴 위치(`wheelBase`, `track`) 높이로 계산. `bounce`는 고도 변화에 반응하는 감쇠 스프링(시각용). `wheelSpin += speed*dt/wheelRadius`.
- 멈춤 복구: `throttle > 0.5`인데 1.5초 동안 이동 < 0.3m면 `stuckTime` 누적 → 진행 반대 방향 3m 이내의 자유로운 육지로 옮기고 `recovered=true`.

- [ ] **Step 1: 실패하는 테스트 작성** — 테스트용 가짜 world: `flat`(높이 0, 모두 FIELD), `slope(deg)`(z 방향 경사), `coast`(z>20 SHALLOW, z>30 DEEP).
  - `stickToYaw`: `({x:0,y:1},0) → 0`; `({x:1,y:0},0) → -π/2`; `({x:0,y:-1},0) → ±π`; `({x:0,y:1},1.2) → 1.2`; `({x:0.05,y:0.05},0) → null`.
  - `reaches max speed on flat`: throttle 1, 3초 → `speed > 0.9*CAR.maxSpeed`.
  - `slower uphill, faster downhill`: 20° 오르막 3초 후 속도 < flat, 내리막 > flat.
  - `never enters deep water`: coast에서 +z로 10초 → 매 스텝 `typeAt(car) !== T.DEEP`, 한 번 `splash === true`, 물속 속도 ≤ `0.35*maxSpeed + 0.01`.
  - `soft bump on tree`: 전방 6m에 `{r:1}` 장애물 → 매 스텝 `dist ≥ 1 + CAR.radius - 0.01`, `bump`가 한 번 이상 true.
  - `recovers when stuck`: 차를 세 방향이 막힌 장애물 주머니에 넣고 throttle 1 → 2초 안에 `recovered === true`.
  - `clamps huge dt`: `stepCar(..., dt=5)` 1회 이동 거리 ≤ `CAR.maxSpeed*1.6*0.05 + 0.01`.
  - `turns toward target`: yaw 0, targetYaw π/2, 1초 후 yaw가 `1.8±0.05` (또는 목표 도달).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `car.js` 구현.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** — `feat: 정글 탐험 차 물리(경사·물·충돌·멈춤 복구)와 조이스틱 방향 매핑`

---

### Task 4: 동물 모델 (`animals.js`)

**Files:**
- Create: `src/games/jungle/animals.js`, `src/games/jungle/animals.test.js`

**Interfaces:**
- Consumes: `T`, `heightAt`, `typeAt`, `mulberry32` from `island.js`; `CAR.radius` from `car.js`
- Produces:
  - `export const SPECIES_IDS = ['elephant','giraffe','zebra','lion','tiger','monkey','parrot','crocodile','hippo','flamingo']`
  - `export const SPECIES` — id별 `{ habitat:'field'|'forest'|'pond', herd:[min,max], size:number(m), reactRadius:number, react:string, actions:[{name, dur}], ride:'roof'|'cab'|'cargo'|null, flies:boolean }`
  - `export const HONK_RADIUS = 35`, `export const AVOID_RADIUS = 7`
  - `export function spawnAnimals(island, seed): Animal[]` — `Animal = {uid, species, x, z, yaw, homeX, homeZ, state, action, actionT, actionIdx, reactCooldown}`; `state ∈ 'idle'|'wander'|'react'|'action'|'aside'|'riding'|'returning'`
  - `export function stepAnimals(animals, ctx: {car: {x,z,speed,yaw}, heightAt, typeAt}, dt): Array<{type:'react', animal}>`
  - `export function pokeAnimal(animals, animal, car): {sound: string, action: string, ride: 'board'|'leave'|null}`
  - `export function honk(animals, car): Animal[]`
  - `export function rideSlots(animals): {roof: Animal|null, cab: Animal|null, cargo: Animal|null}`

SPECIES 값(spec 5.4·5.5):

| id | habitat | herd | ride | react | actions(name) |
|---|---|---|---|---|---|
| elephant | field | 1–3 | – | earFlap | spray, trumpet |
| giraffe | field | 1–3 | – | lookAt | eatLeaves, neckSwing |
| zebra | field | 3–5 | – | alert | buck, gallopCircle |
| lion | field | 1–2 | – | lookAt | yawnRoar, maneShake |
| tiger | forest | 1 | – | crouchLook | stretch, roar |
| monkey | forest | 2–3 | roof | hop | backflip, clapJump |
| parrot | forest | 2–3 | cab | flyUp | flyCircle, bobDance |
| crocodile | pond | 1–2 | – | slideIn | snap, tailSwish |
| hippo | pond | 1–2 | – | peekUp | submergeBubbles, yawn |
| flamingo | pond | 4–6 | cargo | flutter | flockFly, oneLeg |

`dur`는 1.5~3.0초에서 빌더 재량. 경적 반응: zebra는 `runAlongside`(차 옆을 나란히 4초), 새(parrot·flamingo)는 `flyUp`, 나머지는 각자의 `react`.

규칙:
- 스폰: 종마다 1~2무리(herd 범위만큼), field 종은 FIELD, forest 종은 FOREST, pond 종은 연못 가장자리(중심에서 `r+8` 이내, 악어·하마는 물 안 가능). 시작점에서 40m 안에 최소 1무리. 무리 사이 최소 거리 25m.
- 배회: home에서 15m 이내를 느리게 이동(0.6~1.5m/s)·멈춤.
- 반응: 차가 `reactRadius` 안에 새로 들어오면 `state='react'` + 이벤트 1회, `reactCooldown` 8초 동안 같은 동물 재반응 없음.
- 비켜서기: 차가 `AVOID_RADIUS` 안 + 차 전방 ±60°에 있으면 `state='aside'`, 차 진행 방향의 수직으로 3m/s 이동. 동물–차 거리가 `CAR.radius + size*0.4` 미만이 되지 않게 위치 보정. 비켜선 뒤 2초 후 idle.
- poke: 같은 종이 탑승 중이면 그 탑승 동물은 `leave`; 아니면 `ride` 종이고 그 슬롯이 비어 있으면 `board`(state 'riding'); 그 외엔 `action` 재생. 동작은 `actions`를 순환(`actionIdx`)해 연속 poke에서 서로 다른 동작이 나옴. `sound`는 항상 species id.
- leave 후 `returning`: home으로 이동, 도착하면 idle.
- riding 동물은 stepAnimals에서 위치 갱신·비켜서기 대상이 아니다(뷰가 차 앵커에 붙임).

- [ ] **Step 1: 실패하는 테스트 작성**
  - `all species spawn on 100 seeds`: 각 시드에서 10종 모두 ≥1마리, 각 동물 위치가 habitat 규칙 충족(field→`typeAt===FIELD`, forest→FOREST, pond→어떤 연못 중심과 거리 ≤ `r+8`), 시작점 40m 안에 ≥1마리.
  - `react fires once`: 차를 reactRadius 안으로 넣고 60프레임 → react 이벤트 정확히 1회.
  - `steps aside`: 차가 동물 정면 10m에서 6m/s로 직진 3초 → 매 프레임 거리 ≥ `CAR.radius + size*0.4 - 0.01`.
  - `monkey boards then leaves`: poke monkey → `ride==='board'`, `rideSlots().roof === monkey`; 다시 poke → `'leave'`, 상태 `returning`, 60초 step 후 home 3m 이내 & idle.
  - `slot taken plays action`: 원숭이 A 탑승 중 원숭이 B poke → `ride===null`, `action ∈ SPECIES.monkey.actions`.
  - `actions vary`: elephant 4회 poke → 서로 다른 action ≥2종.
  - `three slots at once`: monkey·parrot·flamingo poke → 세 슬롯 모두 채워짐.
  - `honk radius`: 차에서 30m 동물은 반환 목록에 있고 40m 동물은 없음; riding 동물 제외.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `animals.js` 구현.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** — `feat: 정글 탐험 동물 모델(10종 스폰·반응·비켜서기·터치 행동·탑승·경적)`

---

### Task 5: 진이 차 블록 데이터와 3D 모델

**Files:**
- Create: `src/games/jungle/carBricks.js`, `src/games/jungle/carBricks.test.js`, `src/games/jungle/models/brick.js`, `src/games/jungle/models/car.js`

**Interfaces:**
- Produces:
  - `carBricks.js`: `export const STUD = 0.15` (m), `export const PLATE = 0.064`, `export const PALETTE` (아래), `export const CAR_BRICKS: Array<{x,y,z,w,h,d,color, studs?:boolean}>` (단위: x,z,w,d=스터드, y,h=플레이트; 차 로컬 +z=앞, −x=오른쪽), `export const WHEELS: Array<{side:'L'|'R', axle:'front'|'rear', rim:'gray'|'black'}>`, `export const RIDE_ANCHORS = {roof:{x,y,z}, cab:{x,y,z}, cargo:{x,y,z}}` (m, 차 로컬).
  - `models/brick.js`: `export function brickMaterial(colorKey): THREE.Material` (캐시), `export function makeStudsMesh(positions: Array<{x,y,z,color}>): THREE.InstancedMesh[]`, `export function disposeBrickCache()`.
  - `models/car.js`: `export function buildCar(): {group: THREE.Group, wheels: THREE.Object3D[], body: THREE.Object3D, anchors: {roof,cab,cargo: THREE.Object3D}}`, `export function updateCarModel(model, car: Car)` — group 위치/yaw/pitch/roll, body에 `bounce`, 바퀴 `wheelSpin`.
- PALETTE(키: hex, 투명 부품은 `{hex, opacity}`): lime `#a5ca18`, lightGray `#a0a5a9`, darkGray `#6c6e68`, tan `#e4cd9e`, darkTan `#958a73`, nougat `#aa7d55`, reddishBrown `#82422a`, orange `#fe8a18`, red `#c91a09`, yellow `#f2cd37`, white `#f4f4f4`, black `#1b2a34`, darkBlue `#0a3463`, azure `#36aebf`, blue `#0055bf`, transLightBlue `{#aee9ef, 0.45}`, transBlack `{#635f52, 0.6}`, transRed `{#c91a09, 0.7}`, transClear `{#ffffff, 0.3}`.

모델링 기준: spec 5.2 "사진 5장 기준 특징"과 "블록 느낌 구현 원칙"을 그대로 따른다. 전체 약 28스터드(길이) × 12스터드(폭). 블록 하나하나를 사진 보고 손으로 배치(색 바뀌는 곳마다 분리, 각 박스는 0.006m 줄여 이음새가 보이게). 루프랙은 진회색 얇은 격자(가로·세로 바 + 45° 다이아몬드) 메시로, 아래 짐칸 바닥 줄무늬가 비쳐 보여야 한다. 보닛 삼각 트러스, 흰 쐐기 날개 2개, 하늘색 투명 창(양쪽), 흰 테크닉 빔(구멍은 어두운 원판), 노랑 곡면 사이드 패널. 재질 `MeshStandardMaterial({roughness: 0.35, metalness: 0})`, 투명은 `transparent:true, depthWrite:false`. 스터드는 반지름 0.045m·높이 0.03m 원기둥 InstancedMesh(색별), 로고 없음. 바퀴: 트레드 블록이 보이는 검은 타이어(반지름 `CAR.wheelRadius`) + 림 + 회색 기어 허브.

- [ ] **Step 1: 실패하는 테스트 작성** (`carBricks.test.js`)
  - 모든 brick `color`가 PALETTE 키, `w,h,d > 0`.
  - 바운딩 박스 길이(z) 24~30스터드, 폭(x) 10~13스터드.
  - 필수 색 존재: lime, transLightBlue, transBlack, white, orange, red, yellow, darkGray.
  - `WHEELS.length === 4`, `{side:'L', axle:'rear'}`만 `rim==='black'`, 나머지 `'gray'`.
  - `RIDE_ANCHORS.roof.y > RIDE_ANCHORS.cargo.y`, `cab.z > roof.z`(운전석이 앞).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** `carBricks.js` 데이터 작성 → `npm test` PASS.
- [ ] **Step 4:** `models/brick.js`, `models/car.js` 구현. Task 1의 `index.js` 임시 씬에 차를 띄우고 천천히 회전시킨다.
- [ ] **Step 5: 시각 검증** — `npm run dev`로 띄워 차를 오른쪽 옆·왼쪽 옆·앞·위에서 캡처하고 `asset/lego_truck_2·3·4·5.jpg`와 나란히 비교. 체크: 흰 날개 2개, 루프랙 아래 줄무늬, 보닛 트러스, 주황 범퍼 모서리, 빨강 투명 라이트, 왼쪽 뒷바퀴 검정 림, 스터드·이음새가 보이는 블록 느낌. 다른 부분이 있으면 데이터 수정.
- [ ] **Step 6: Commit** — `feat: 정글 탐험 진이 블록 차 3D 모델(블록 데이터·스터드·플라스틱 재질)`

---

### Task 6: 세계 렌더링 (`world.js`)

**Files:**
- Create: `src/games/jungle/world.js`

**Interfaces:**
- Consumes: `Island`, `T`, `heightAt`, `GRID`, `WORLD_SIZE` from `island.js`
- Produces: `export function buildWorld(island, renderer): {scene: THREE.Scene, sun: THREE.DirectionalLight, update(focus: {x,z}), dispose()}`

내용: 지형 `PlaneGeometry(WORLD_SIZE, WORLD_SIZE, GRID-1, GRID-1)`에 heights를 넣고 타입별 vertex color(모래 `#e8d79b`, 들판 `#8cc152`, 숲 바닥 `#4f8a3a`, 언덕 `#7aa457`→높을수록 흙색 `#9b8a5a`, 연못 바닥 `#5c7a52`), flatShading으로 로우폴리 느낌. 바다: 섬보다 넓은(2000m) 평면 `#2a8fd0`, 투명도 0.85, 가벼운 물결(vertex 시간 오프셋 또는 normal 스크롤). 연못 물 평면(y=−0.15). 하늘: 그라데이션 돔(위 `#6ec3f5` → 수평선 `#d8f0ff`). 안개 `THREE.Fog(#d8f0ff, 160, 700)` — 언덕 위에서 섬 전체와 수평선이 보여야 함. 조명: Hemisphere + Directional(그림자 맵 2048, 그림자 카메라 ±40m를 `update(focus)`에서 차 따라 이동). 나무(야자/활엽/덤불)·바위: 로우폴리 지오메트리 InstancedMesh, 높이는 `heightAt`. 동물·차는 이 모듈 밖에서 scene에 추가.

- [ ] **Step 1:** `world.js` 구현, `index.js`에서 `generateIsland(Date.now() % 2**31)` → `buildWorld` → 자유 궤도 임시 카메라로 확인.
- [ ] **Step 2: 시각 검증** — 개발 서버에서 섬 전체(위에서), 언덕 꼭대기 높이 시점, 해변·얕은 물·바다 경계, 연못, 숲 밀도를 캡처해 확인. 수평선까지 보이고 경계에서 지형이 잘려 보이지 않아야 함.
- [ ] **Step 3: Commit** — `feat: 정글 탐험 섬 렌더링(지형·바다·하늘·안개·나무 인스턴싱·그림자)`

---

### Task 7: 동물 블록 모델 10종과 애니메이션 (`models/animals.js`)

**Files:**
- Create: `src/games/jungle/models/animals.js`

**Interfaces:**
- Consumes: `SPECIES`, `Animal` from `animals.js`; `brickMaterial`, `makeStudsMesh` from `models/brick.js`
- Produces:
  - `export function buildAnimal(speciesId): {group: THREE.Group, parts: Record<string, THREE.Object3D>, hitRadius: number}` — `parts`에는 애니메이션용 피벗(`head`, `neck`, `jaw`, `trunk`, `tail`, `legFL/FR/BL/BR`, `wingL/R`, `ears` 등 종에 맞게). `hitRadius = max(size*0.6, 1.2)` (작은 동물도 탭하기 쉽게).
  - `export function animateAnimal(model, animal: Animal, time: number, dt: number, fx: {spawnWater(pos, dir), spawnBubbles(pos)})` — 상태/동작별 절차적 애니메이션: 걷기 다리 흔들기, `react`·`actions` 각 이름(Task 4 표)과 `runAlongside`·`flyUp`·riding 포즈(원숭이 앉기, 앵무새 앉기, 플라밍고 짐칸 안 서기)를 모두 구현. 코끼리 `spray`는 `fx.spawnWater`로 물줄기 파티클(차 방향), 하마 `submergeBubbles`는 `fx.spawnBubbles`.

스타일: 차와 같은 블록 스타일(박스 조합 + 윗면 스터드 + 같은 플라스틱 재질 계열), 대략 실제 크기 비율(코끼리 3.2m, 기린 높이 5m, 원숭이 0.8m 등)이지만 귀엽게 머리를 크게.

- [ ] **Step 1:** 10종 `buildAnimal` 구현.
- [ ] **Step 2:** `animateAnimal` 구현(모든 react/action/riding 이름 처리 — 처리 안 된 이름이 오면 콘솔 경고).
- [ ] **Step 3: 시각 검증** — 임시 진열 장면(10종 일렬)에서 각 종이 알아볼 수 있는지 캡처, 각 action을 순서대로 재생해 확인.
- [ ] **Step 4: Commit** — `feat: 정글 탐험 블록 동물 10종 모델과 행동 애니메이션`

---

### Task 8: 게임 통합 — 조작·카메라·동물 상호작용 (`index.js`)

**Files:**
- Modify: `src/games/jungle/index.js`, `src/styles.css`

**Interfaces:**
- Consumes: Task 2~7의 모든 export, `createMuteButton`, `resumeAudio`
- Produces: 완성된 `mount/unmount`

구성:
- **루프**: `createLoop`(engine/loop.js). 매 프레임 입력 → `stickToYaw`(조이스틱 누르기 시작 시점의 카메라 yaw로 고정, spec 5.3) → `stepCar` → `stepAnimals` → 모델 갱신(`updateCarModel`, `animateAnimal`) → 카메라 → `world.update(car)` → render.
- **조이스틱** `.jungle-joystick`(좌하단, 지름 150px, safe-area 반영): 자기 `pointerId`만 추적, 바깥 링 + 손잡이, `throttle = min(1, 길이)`.
- **경적** `.jungle-horn`(우하단, 지름 96px, 📯 또는 "빵빵"): `honk()` + 경적음.
- **PC 키보드**: 방향키/WASD → stick 벡터, 스페이스 → 경적. window 리스너, unmount에서 해제.
- **카메라**: 차 뒤 9m·위 4.5m에서 차를 바라보는 추적, 지형 아래로 내려가지 않게 `heightAt+1.5` 하한. 캔버스 드래그(조이스틱·경적 이외 포인터, 이동 > 8px)로 궤도 yaw/pitch 회전, 손 뗀 후 2초 뒤부터 차 뒤로 부드럽게 복귀.
- **탭**: 이동 < 8px·300ms 이내 포인터업 → raycast, 각 동물 `hitRadius` 구에 대해 판정(가장 가까운 것) → `pokeAnimal` → 소리(Task 9 전에는 `sfx.place` 임시) + 동작. `board`면 동물 group을 `anchors[slot]`에 부착(점프 트윈 0.6초), `leave`면 월드로 떼어 차 옆에 내려놓음.
- **riding 위치**: 뷰가 anchors 월드 좌표로 animal.x/z 동기화.
- **파티클**: 간단한 풀링 파티클 시스템(Points 또는 작은 박스 InstancedMesh) 하나로 `stepCar`의 `splash`/`inWater` 중 바퀴 물보라, 코끼리 물줄기(`fx.spawnWater`), 하마 거품(`fx.spawnBubbles`)을 처리.
- **품질 안전장치**: 2초 평균 프레임 > 22ms면 pixelRatio 2 → 1.5 → 1.25 순으로 낮춤.
- **hint**: `조이스틱으로 운전 · 동물을 톡! · 빵빵으로 친구 부르기`.
- **첫 제스처**에서 `resumeAudio()`.

- [ ] **Step 1:** 위 구성 구현, Task 5~7 임시 장면 코드 제거.
- [ ] **Step 2:** `npm test` PASS (모델 회귀 없음), `npm run build` 성공.
- [ ] **Step 3: 플레이 검증 (PC)** — 방향키로 섬 일주: 언덕 오르막 감속·내리막 가속, 해변→얕은 물 물보라와 감속, 깊은 물 진입 불가, 나무에 부드럽게 튕김, 동물 접근 반응·비켜서기, 탭 행동, 원숭이·앵무새·플라밍고 탑승/하차, 경적 반응(얼룩말 나란히 달리기).
- [ ] **Step 4: 플레이 검증 (iPad)** — `npm run dev -- --host` → iPad Air 5 Safari: 조이스틱 방향이 "누른 쪽 = 가는 쪽"인지, 언덕 위 전망, 60fps 체감, 회전/분할화면 리사이즈.
- [ ] **Step 5:** 발견된 수치(반응 거리, 카메라 거리, 속도) 조정.
- [ ] **Step 6: Review Focus 검증** — (1) 허브↔정글 20회 왕복 후 정상 렌더, 콘솔에 WebGL 컨텍스트 경고 없음. (2) iPad에서 조이스틱 누른 채 다른 손가락으로 동물 탭·화면 드래그 → 각각 독립 동작, 조이스틱 손을 떼도 드래그 유지.
- [ ] **Step 7: Commit** — `feat: 정글 탐험 플레이 통합(조이스틱·경적·추적 카메라·동물 터치·탑승)`

---

### Task 9: 소리 — 실제 녹음 수집과 재생 (`sounds.js`)

**Files:**
- Modify: `src/engine/audio.js` (export 추가), `src/games/jungle/index.js`
- Create: `src/games/jungle/sounds.js`, `src/games/jungle/sounds/<speciesId>.mp3` ×10, `src/games/jungle/sounds/CREDITS.md`

**Interfaces:**
- Produces:
  - `audio.js`: `export function getAudioContext(): AudioContext|null` (기존 `getCtx` 노출).
  - `sounds.js`: `export function loadAnimalSounds(): Promise<void>` (실패한 파일은 건너뜀), `export function playAnimal(speciesId)`, `export function createEngineSound(): {setSpeed(ratio: 0..1), stop()}` (합성: 저음 톱니파 + 저역통과, 피치 60→140Hz), `export function playSplash()`, `export function playHorn()` (합성 2음 빵빵). 모두 `isMuted()`이면 무음, AudioContext 없으면 no-op.

- [ ] **Step 1: 녹음 찾기** — 웹에서 10종 울음소리 검색(사용자 허락됨). 우선순위: CC0(Wikimedia Commons public domain, Freesound CC0, BigSoundBank 등) → CC-BY. 종별 1~3초 구간이 깨끗한 것. 기린은 녹음이 없으면 콧김/잎 씹는 효과음(CC0)으로 대체. 각 파일 URL·작자·라이선스를 기록.
- [ ] **Step 2: 다듬기** — `ffmpeg -version` 확인 후 있으면 `ffmpeg -i in -ss <start> -t <dur> -ac 1 -ar 44100 -b:a 96k out.mp3`(+ 앞뒤 0.05s 페이드). 없으면 mp3 원본만 쓰거나 사용자에게 설치를 요청. 파일당 ≤ 60KB 목표. `src/games/jungle/sounds/`에 `elephant.mp3` 등 종 id 이름으로 저장.
- [ ] **Step 3:** `CREDITS.md`에 표(동물, 파일, 원본 URL, 작자, 라이선스, 가공 내용). CC-BY가 하나라도 있으면 topbar에 `ⓘ` 버튼 → 소리 출처 목록 오버레이.
- [ ] **Step 4:** `sounds.js` 구현(파일 URL은 `new URL('./sounds/x.mp3', import.meta.url)`로 Vite가 해시 자산 처리), `index.js`의 임시 소리 교체: 탭→`playAnimal`, 물 진입→`playSplash`, 경적→`playHorn`, 매 프레임 `engine.setSpeed(car.speed/CAR.maxSpeed)`, unmount에서 `engine.stop()`.
- [ ] **Step 5: Review Focus 검증** — (a) sounds 폴더의 파일 하나 이름을 임시로 바꿔 빌드·실행 → 해당 동물만 무음, 나머지·게임 정상. (b) 음소거 상태로 진입 → 엔진음 포함 무음, 음소거 해제 시 엔진음 재개. (c) iPad에서 첫 탭 전 오디오 잠금 상태에도 에러 없음.
- [ ] **Step 6:** `npm run build` → `dist/assets`에 mp3 10개 포함 확인. iPad에서 10종 소리 확인.
- [ ] **Step 7: Commit** — `feat: 정글 탐험 소리(동물 실제 녹음 10종·엔진·물보라·경적) + 출처 기록`

---

### Task 10: 문서 정리

**Files:**
- Modify: `CLAUDE.md`, `DEVLOG.md`

- [ ] **Step 1:** `CLAUDE.md`의 Commands에 `npm test`(node:test, `src/**/*.test.js`) 추가, "참조 구현: 정글 탐험(`src/games/jungle/`)" 절 추가 — three.js 3D 게임 예제(동적 import 코드 스플리팅, 순수 모델/three 뷰 분리, dispose·forceContextLoss 필수, 조이스틱 방향 고정 방식, 녹음 사운드는 `getAudioContext()` 공유).
- [ ] **Step 2:** `DEVLOG.md`에 #38 이후 누락 기록(배틀 아레나·비활성화, 탱크 무기 개편 등은 git log 기준 한 줄씩)과 정글 탐험 항목 추가.
- [ ] **Step 3:** `npm test` PASS, `npm run build` 성공.
- [ ] **Step 4: Commit** — `docs: 정글 탐험 참조 구현·테스트 명령·DEVLOG 갱신`
