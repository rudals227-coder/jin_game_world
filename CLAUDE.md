# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

여러 미니게임을 모아놓은 허브형 웹앱. 바닐라 JS + HTML5 Canvas, 빌드는 Vite. PC에서 개발하고 실제 플레이는 아이패드 Safari에서 URL 접속으로 한다. 백엔드 없음 — 전부 클라이언트 사이드 정적 앱이며, 호스팅은 정적 파일만 서빙한다.

## Commands

- `npm install` — 의존성 설치 (Vite만)
- `npm run dev` — 개발 서버 (HMR)
- `npm run dev -- --host` — **아이패드 테스트용**. 출력된 Network URL(`http://<PC-LAN-IP>:5173`)을 같은 와이파이의 아이패드 Safari로 접속. Windows 방화벽에서 Node의 사설망 접근 허용 필요.
- `npm run build` — `dist/`에 정적 빌드
- `npm run preview` — 빌드 결과 로컬 확인
- `npm test` — 단위 테스트(Node 내장 `node:test`, `src/**/*.test.js`). 추가 의존성 없음.
- 배포: `dist/`를 정적 호스팅(GitHub Pages 등)에 업로드. `vite.config.js`의 `base: './'` 덕분에 서브경로 호스팅에서도 자산 경로가 유지된다.

테스트는 순수 모델 파일 옆에 `*.test.js`로 둔다(현재 `src/gate/`, `src/hub/`, `games/jungle/`, `games/ocean/`). 모델 로직(`games/*/puzzle.js`, `editor.js` 등)은 캔버스에 의존하지 않는 순수 함수라 단위 테스트를 붙이기 쉽다.

개발용 `dev/jungle.html`(+`dev/showroom.js`, `dev/scripts.js`, `dev/shot.sh`)은 관문을 건너뛰고 정글 게임·모델 쇼룸을 바로 띄우는 하네스다. 빌드에 포함되지 않는다.

## Architecture

**단일 페이지 + 해시 라우팅.** 서버 설정 없이 정적 URL로 동작하도록 history API 대신 해시를 쓴다. 어떤 경로에서 새로고침해도 안전.
- `#/` → 허브 (`src/hub/hub.js`)
- `#/game/<id>` → 해당 게임

라우터(`src/router.js`)는 화면 전환 시 **이전 화면의 unmount를 반드시 호출**해 RAF 루프·이벤트·DOM을 정리한다. 게임 로드는 동적 import라 코드 스플리팅된다.

### 게임 모듈 계약 (가장 중요)

모든 게임은 `src/games/<id>/index.js`에서 이 인터페이스를 export한다:

```js
export function mount(container) {
  // container 안에 canvas/DOM 생성 + 게임 시작
  return function unmount() {
    // RAF 정지, 포인터 이벤트 해제, 캔버스/DOM 제거
  };
}
```

이 계약만 지키면 게임끼리 서로 몰라도 되고, 라우터/허브가 균일하게 다룬다.

### 새 게임 추가 절차

1. `src/games/<id>/index.js` 생성 — 위 `mount/unmount` 계약 구현.
2. `src/games/registry.js`의 `games` 배열에 `{ id, title, desc, load: () => import('./<id>/index.js') }` 추가.
   → 허브 카드는 레지스트리에서 자동 생성된다. 허브/라우터 수정 불필요.
3. 게임 내부는 **모델(순수 상태·규칙) / 뷰(렌더+입력) 분리**를 따를 것. 쿤판(`khunphan/`)이 참조 구현이다.

### 엔진 유틸 (`src/engine/`) — 재사용 헬퍼, 프레임워크 아님

- `canvas.js` `createCanvas(container, {onResize})` — devicePixelRatio 스케일링 + ResizeObserver(아이패드 회전/분할화면 대응). 렌더는 **CSS 픽셀 좌표계**로 그리면 됨. `destroy()`로 정리.
- `input.js` `attachPointer(target, {onDown,onMove,onUp})` — Pointer Events 통합(마우스=터치 동일 경로). 좌표는 target 로컬 CSS 픽셀. `detach()` 반환.
- `loop.js` `createLoop(update)` → `{start, stop}` — RAF 루프. unmount에서 `stop()` 필수(중복 루프 방지).

### 참조 구현: 쿤판(`src/games/khunphan/`)

- `puzzle.js` — 순수 모델: 4×5 보드, 피스 이동 규칙(`canShift`/`shift`), 승리 판정(`isSolved`), 종류별 크기(`KINDS`), 출구(`GOAL`). 캔버스를 전혀 모른다.
- `editor.js` — 순수 모델: 피스 배치/제거(`place`/`removeAt`)와 검증(`validateLayout`: 겹침·경계·큰 말 1개).
- `levels.js` — 기본 배치(`classicLayout`)와 localStorage 커스텀 문제 저장/로드.
- `index.js` — 뷰: 위 모델들을 캔버스 렌더·포인터 입력에 연결. **풀기 모드**(드래그로 슬라이드)와 **직접 배치 모드**(팔레트 선택→탭으로 배치/제거→"이 문제 풀기"/"저장") 두 모드 토글. 슬라이드 easing은 `disp` 맵으로 표시 위치를 논리 위치에 수렴시켜 구현.

### 참조 구현: 벽돌깨기(`src/games/breakout/`)

실시간(물리) 게임 예제. `engine/loop.js`의 RAF 루프로 매 프레임 `step(dt)`(공/패들/벽돌 충돌) 후 렌더. 좌표는 현재 캔버스 크기 기준 픽셀이며, 회전/리사이즈 시 `onResize`에서 위치를 비율 스케일해 상태를 유지한다. 패들은 포인터 이동을 따라가고(누른 채 드래그), 탭으로 발사/재시작. 상태: `ready`/`playing`/`won`/`lost`.

### 참조 구현: 달 착륙선(`src/games/lander/`)

물리 + **온스크린 조종 버튼** 예제. 중력/분사/회전/연료 물리, 지형·착륙장 생성, 착륙/추락 판정. 조작은 `.game-stage` 위에 절대배치한 버튼 3개(`.lander-controls`, pointerdown/up로 입력 플래그 토글)와 PC 키보드(방향키/스페이스, window 리스너)를 병행 — 새 게임에서 터치 버튼 UI가 필요할 때 참고. 지속 사운드는 `engine/audio.js`의 `startThrust/stopThrust`(노이즈 루프). unmount에서 window 키 리스너와 분사음 정리 필수.

### 참조 구현: 광산 채굴(`src/games/mining/`)

팩맨 스타일 격자 미로 게임. `maze.js`(순수 모델: 타일 상수·ASCII 레벨 파싱·`passable`/`isDiggable`/`collectAt`/`dig`/`gemsRemaining`)와 `index.js`(뷰) 분리. 이동은 **격자 정렬 + 방향 버퍼링**: 엔티티는 셀 단위 float 좌표로 인접 셀 중심(`target`)을 향해 이동, 중심 도달 시에만 방향 재결정(`want`). 몬스터 AI는 교차로에서 그리디(추적)/랜덤(배회), 후진 금지. 조작은 `.dpad`(십자, styles.css) — pointerdown으로 `want` 설정(누른 방향 유지) + 키보드. 벽 파기(`%`)가 팩맨 대비 차별 기능.

### 참조 구현: 정글 탐험(`src/games/jungle/`)

**three.js 3D 게임** 예제. 이 프로젝트에서 유일하게 외부 런타임 의존성(`three`)을 쓰며, 게임 모듈이 동적 import되므로 three는 이 게임 청크에만 들어간다(허브 번들에 없음).
- **순수 모델(three 모름, 테스트 있음)**: `island.js`(시드 기반 섬 생성: 높이맵·지형 종류·연못·나무·바위·스폰, `heightAt`/`typeAt`), `car.js`(아케이드 차 물리: 자전거 모델 조향·후진·경사·물·해안 미리 제동·충돌·끼임 복구, 충돌은 몸 원 3개 `carCircles` vs 줄기·바위 `island.solids`), `gearbox.js`(엔진음용 rpm·기어), `quality.js`(해상도 자동 조절 판단), `animals.js`(10종 스폰·반응·비켜서기·터치 행동·탑승·경적), `carBricks.js`(진이 블록 차를 브릭 단위 데이터로).
- **뷰**: `world.js`(지형 메시·바다·하늘·안개·나무 인스턴싱·그림자), `models/`(브릭 그룹 빌더, 차, 블록 동물과 행동 애니메이션), `index.js`(입력·카메라·루프·탭 레이캐스트·파티클).
- 좌표: 미터, 섬 중심 원점, 지면 x–z, 전방 `(sin yaw, cos yaw)`, three에서 `rotation.y = yaw`.
- **조작**: 좌하단 ◀ ▶ 핸들, 우하단 ▲ 가속 / ▼ 브레이크·후진 + 경적(asset의 '레고 트럭 정글 레이스' 방식). 버튼마다 setPointerCapture로 여러 손가락 동시 입력, 캔버스 드래그(카메라)·탭(동물)은 pointerId로 분리. 창 blur/앱 숨김 시 눌림 초기화.
- **정리 필수**: unmount에서 루프 정지, 리스너 해제, `disposeScene` + `disposeBrickCache` + `renderer.dispose()` + `renderer.forceContextLoss()` — 안 하면 허브 왕복 시 WebGL 컨텍스트가 샌다.
- **소리**: 동물 울음은 실제 녹음(`sounds/*.mp3`, 출처 `sounds/CREDITS.md` + 게임 내 ⓘ). `engine/audio.js`의 `getAudioContext()`로 공유 컨텍스트·음소거를 따른다. 엔진·물보라·경적은 합성.
- 품질 안전장치: 2초 평균 프레임 > 22ms면 pixelRatio를 2→1.5→1.25→1로 낮춤.

### 참조 구현: 해저 탐험(`src/games/ocean/`)

진이의 레고 잠수함(SUB86)으로 산호초~깊은 협곡을 다니며 집게로 수집품을 캐는 three.js 3D 게임. 실패·제한(산소·배터리) 없음. **정글 코드는 고치지 않고 부품만 import**: `../jungle/models/brick.js`(`buildBrickGroup`·`disposeBrickCache`), `../jungle/carBricks.js`(`STUD`·`PLATE`), `../jungle/quality.js`, `../jungle/island.js`(`mulberry32`).
- **순수 모델(three 모름, 테스트 있음)**: `seabed.js`(시드 기반 해저: 높이맵 얕음 > -18 > 중간 > -40 > 깊음, 협곡·바위 아치·바위벽으로 둘러싼 비밀 구덩이·소용돌이 4개·수집품 배치, `floorAt`/`zoneAt`/`inSecret`), `sub.js`(잠수함 3D 이동: 손 떼면 떠 있기, 수면·바닥·벽 미끄러짐, 끼임 복구), `claw.js`(집게 대상 고르기·허탕·박힌 물건 여러 번 당기기, 사거리 6m + 멀면 희미한 힌트), `vortex.js`(끌려감→회전→순간이동→재포획 대기), `creatures.js`(11종 스폰·비켜서기·돌고래 따라오기·톡 행동), `collection.js`(14종 수집품·도감 localStorage `jgw.ocean.collection`, 깨지거나 막히면 빈 도감), `ambience.js`(깊이별 물빛·안개·밝기), `subBricks.js`(잠수함 브릭 데이터).
- **뷰**: `world.js`(지형·수면·산호·해초 흔들림·바위·빛줄기·바다 눈·소용돌이 나선), `models/`(`sub.js` 잠수함+집게 팔+라이트, `items.js` 수집품+대상 강조 빛 구슬, `creatures.js` 생물 블록 모델+행동 애니메이션), `sounds.js`, `index.js`(입력·카메라·루프·탭 판정·도감 패널).
- 좌표: 미터, 맵 중심 원점, 수면 y=0(물속은 y<0), 전방 `(sin yaw, cos yaw)`.
- **조작**: 좌하단 십자(◀ ▶ 돌기, ⤒ ⤓ 위아래), 우하단 🦀 집게 + ▲ 앞 / ▼ 뒤, 위쪽 💡 라이트·📖 도감·ⓘ 소리 출처. 키보드: 방향키/A·D, W/S·PageUp/PageDown, 스페이스(집게), L(라이트). 캔버스 드래그는 카메라, 탭은 광선–생물 중심 거리로 생물 선택.
- **소리**: 돌고래·혹등고래는 Wikimedia Commons CC0 녹음(`sounds/*.wav`, 출처 `sounds/CREDITS.md` + 게임 내 ⓘ), 나머지는 합성.
- **정리 필수**: 정글과 같음(루프·리스너·`disposeScene`·`disposeBrickCache`·`renderer.dispose()`·`forceContextLoss()`) + 바다 소리 `stop()`, 날아가는 이모지·타이머 정리.
- 개발 하네스: `dev/ocean.html`(`?remount=N` 누수 확인, `?script=` → `dev/oceanScripts.js`의 drive·place·grab·vortex·tap·sounds 등).

### 수학 관문 (`src/gate/`)

라우터가 새로고침 전까지 한 번, 어떤 경로든 먼저 띄우는 5문제 관문. 모델/뷰 분리:
- `numbers.js` — 단계(1~5)별 숫자 범위 `pickPair`/`pickAddTerms`. 뺄셈은 항상 `(a+b) − b`로 만들어 받아내림이 덧셈 받아올림과 같아짐.
- `problems.js` — `makeRound(level, rng, recentStories)`로 5문제(덧셈·뺄셈 필수 + 단계별 빈칸·크기 비교·이야기), `checkAnswer`, `nextLevel(level, wrongCount)`(0회 +1, 3회 이상 −1). 문제는 `parts` 토큰(`'?'`=답 자리) 또는 이야기 `text`.
- `stories.js` — 이야기 문장 틀(`TEMPLATES`)·물건·인물, 받침 조사 `josa`, 최근 10개 틀 반복 방지 `pushRecent`.
- `store.js` — 단계·최근 틀 localStorage 저장(`jgw.gate.level`, `jgw.gate.recentStories`). 접근 실패·깨진 값이면 기본값.
- `mathGate.js` — 뷰: 유형 칩·단계 배지·숫자패드/비교 버튼(`<` `=` `>`)·연습장·폭죽.

### 허브 (`src/hub/`)

- `picks.js` — 순수: `pickHub(games, {lastId, date})` → 이어서 하기(마지막 게임, 없으면 `jungle`, 그것도 없으면 첫 게임)·오늘 추천(날짜별, 혼자 하는 게임 우선)·둘이서(`'2인 대전'` 태그). 마지막 게임은 라우터가 mount 후 `recordLastGame`(`jgw.lastGame`)으로 기록.
- `hub.js` — 뷰: 로고+날짜 헤더, 큰 카드 + 작은 카드 2개, 모든 게임 타일(레지스트리 `cover` 사용). 새 게임은 레지스트리 추가만으로 타일·추천 후보가 된다.

## iPad Safari 규약 (전 게임 공통)

- `index.html` viewport 메타로 핀치/더블탭 줌 차단, `viewport-fit=cover`로 노치 영역 활용.
- 게임 캔버스는 `touch-action: none`(드래그 조작), body는 `overscroll-behavior: none`(당겨서 새로고침/바운스 방지). `styles.css`에 정의됨.
- 입력은 항상 Pointer Events(`engine/input.js`)로 — 마우스/터치 분기하지 말 것.
- 캔버스는 devicePixelRatio로 스케일(`engine/canvas.js`) → 레티나에서 선명.
- 레이아웃은 `safe-area-inset` 여백을 반영(`--safe-*` CSS 변수).
