# 덧셈 관문·허브 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 관문을 "섞어 풀기 + 5단계 자동 조절"(이야기 문제 생성 포함)로, 허브를 "이어서 하기 + 추천 2개 + 전체 타일" 레이아웃으로 바꾼다.

**Architecture:**
- 문제 생성·채점·단계 조절·이야기 문장 만들기는 DOM을 모르는 순수 모듈(`src/gate/numbers.js`, `stories.js`, `problems.js`)에 둔다. `mathGate.js`는 그 결과를 그리고 입력만 받는다.
- 허브의 고르기 규칙(이어서 할 게임, 오늘 추천, 2인 게임, 날짜 문구)은 순수 모듈 `src/hub/picks.js`에 둔다. `hub.js`는 그것을 렌더한다.
- 라우터는 게임을 띄울 때 마지막 게임 id를 localStorage에 기록한다.

**Tech Stack:** 바닐라 JS(ESM), Vite 5, Node 내장 `node:test`(추가 의존성 없음).

**Spec:** `docs/superpowers/specs/2026-12-14-gate-hub-redesign-design.md`

**브랜치:** `feat/gate-hub-redesign` (main에서 분기, 이미 생성됨). 정글 탐험은 이 브랜치에 없다. 허브 기본값이 `jungle`이 없을 때도 동작해야 한다.

## Global Constraints

- 보상 장치(별·포인트·선물)와 인사 멘트("진아, 오늘도 왔구나")는 넣지 않는다.
- 단계: 1~5, 시작 3. 한 판 끝에 틀린 제출 0회면 +1, 3회 이상이면 −1, 그 사이면 유지.
- 한 판 5문제, 덧셈 1·뺄셈 1은 항상 포함. 뺄셈 답은 0 이상. 이야기 문제는 한 판에 최대 2개.
- 이야기: 상황 5가지(합치기·더 생기기·덜어내기·차이·묶음) × 틀 4~5개(총 20~25), 물건 15~20개, 최근 문장 틀 10개는 다시 쓰지 않음(localStorage).
- localStorage 키: `jgw.gate.level`, `jgw.gate.recentStories`, `jgw.lastGame`. localStorage 접근은 모두 try/catch. 실패하면 기본값을 쓴다(Safari 개인정보 보호 모드).
- iPad Safari 규약(CLAUDE.md): Pointer Events, 터치 대상 ≥ 44px, safe-area 여백.
- 커밋 메시지는 한국어 `feat:`/`docs:` 접두사. 끝에 다음 두 줄을 붙인다.
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01E6ZrW1N9PXGxHHEhbDfAPN`

## Review Focus

1. **모든 단계에서 숫자가 규칙을 지키는지:** 뺄셈·빈칸 답이 음수가 아니어야 한다. 2단계는 받아올림이 없고, 3단계는 받아올림이 있어야 한다. → Task 1에서 단계마다 시드 500회 속성 테스트.
2. **localStorage가 없거나 값이 깨졌을 때:** `"abc"`, `"9"`, 깨진 JSON이 들어 있으면 단계 3, 빈 기록으로 시작해야 한다. → Task 3 `loadLevel`/`loadRecent` 테스트.
3. **기록된 마지막 게임 id가 레지스트리에 없을 때:** main 브랜치의 `jungle`처럼 없는 id면 기본값으로 대체해야 한다. → Task 4 테스트.
4. **이야기 문장의 조사:** "사탕을", "바나나를", "레고 블록을", "진이가", "원숭이는"처럼 받침에 맞아야 한다. → Task 2 `josa` 테스트와 생성 문장 검사.
5. **크기 비교 키보드 입력:** PC에서 `=`는 지금 "확인" 키인데, 크기 비교 문제에서는 답 `=`여야 한다. → Task 3 수동 확인 항목.

---

### Task 1: 숫자 범위와 한 판 문제 생성 (`numbers.js`, `problems.js`)

**Files:**
- Create: `src/gate/numbers.js`, `src/gate/problems.js`, `src/gate/problems.test.js`
- Modify: `package.json` (scripts에 `"test": "node --test \"src/**/*.test.js\""`를 추가한다. feat/jungle-explorer 브랜치와 같은 줄이라 병합 충돌이 없다)

**Interfaces:**
- Produces (`numbers.js`):
  - `pickPair(level: number, rng: () => number): [number, number]`: 두 항 덧셈 쌍 `[a, b]`. 단계별 규칙:
    - L1: a, b ∈ 1..9
    - L2: a ∈ 10..99, b ∈ 1..9, `a%10 + b ≤ 9` (받아올림 없음)
    - L3·L4: a, b ∈ 10..89, `a%10 + b%10 ≥ 10`, `a + b ≤ 99`
    - L5: a ∈ 100..899, b ∈ 10..99, `a%10 + b%10 ≥ 10`
    - 뺄셈은 항상 `(a+b) − b = a`로 만든다. 그래서 받아내림 여부가 덧셈의 받아올림과 같아진다.
  - `pickAddTerms(level, rng): number[]`: L4는 `[10..99, 1..9, 1..9]` 세 항이고, 나머지 단계는 `pickPair` 결과다.
  - `randInt(lo, hi, rng): number`
- Produces (`problems.js`):
  - `LEVEL_MIN = 1`, `LEVEL_MAX = 5`, `START_LEVEL = 3`, `ROUND_SIZE = 5`
  - `KIND_LABEL = { add: '덧셈', sub: '뺄셈', blank: '빈칸', compare: '크기 비교', story: '이야기' }`
  - `Problem` = `{ kind, label, parts: string[] | null, text: string | null, answer: number | '<' | '=' | '>', input: 'pad' | 'compare', templateId?: string }`
    - `parts`는 화면 토큰이고 `'?'`가 답 자리다. 예: `['?', '+', '27', '=', '35']`, `['46', '+', '9', '?', '53']`. 뺄셈 기호는 `'−'`(U+2212)를 쓴다.
    - 이야기 문제는 `parts: null`이고 `text`에 문장이 들어간다.
  - `kindsForLevel(level): string[]`
    - L1: `['add','sub']`
    - L2: `+ 'blank'`
    - L3: `+ 'compare'`
    - L4·L5: `+ 'story'`
  - `makeRound(level, rng, recentStories: string[]): { problems: Problem[], recentStories: string[] }`
    - 덧셈 1개와 뺄셈 1개를 먼저 넣는다.
    - 나머지 3개는 `kindsForLevel(level)`에서 무작위로 고른다. story는 최대 2개다.
    - 마지막에 5개 순서를 섞는다.
    - story는 Task 2의 `makeStory`를 호출하고, `recentStories`를 갱신해 돌려준다.
    - Task 2 전까지는 `kindsForLevel`에서 story를 빼고 테스트한다. Task 2에서 연결한다.
  - `checkAnswer(problem, input: string): boolean`: pad는 `Number(input) === answer`, compare는 문자열 비교다.
  - `nextLevel(level, wrongCount): number`: 1..5로 자른다.

- [ ] **Step 1: 실패하는 테스트 작성** (`src/gate/problems.test.js`). 시드 rng 헬퍼(mulberry32)를 테스트 파일 안에 둔다.
  - `pickPair L1~L5 x 500회: 위 단계 규칙 모두 만족`
  - `L2는 받아올림 없음, L3/L5는 일의 자리 받아올림 있음`
  - `pickAddTerms(4)는 세 항, 첫 항 10..99, 나머지 1..9`
  - `makeRound 모든 단계 x 200회: 5문제, add ≥1, sub ≥1, kind ⊆ kindsForLevel(level)`
  - `모든 문제의 answer 검증`
    - add/sub/blank: parts에서 '?'를 answer로 바꾼 식을 계산하면 등호 양쪽이 같다.
    - compare: 좌변 값과 우변을 비교한 결과가 answer와 같다.
    - 숫자 답은 0 이상이다.
  - `compare 문제는 input === 'compare', 나머지는 'pad'`
  - `nextLevel(3,0)===4, nextLevel(3,3)===2, nextLevel(3,2)===3, nextLevel(5,0)===5, nextLevel(1,5)===1`
  - `checkAnswer: {answer:35}에 '35' true, '36' false / {answer:'>'}에 '>' true`
- [ ] **Step 2: 실행해서 실패 확인.** `npm test`. Expected: `Cannot find module .../numbers.js` 등으로 FAIL.
- [ ] **Step 3: `numbers.js`, `problems.js` 구현.**
  - blank: add나 sub 중 하나를 고르고, 빈칸 위치는 첫 항이나 둘째 항 중 무작위로 정한다.
  - compare: 좌변은 `pickPair`로 만든 `a + b` 또는 `(a+b) − b`이고, 우변은 `값 + d`다. d는 0(약 1/3 확률) 또는 ±1..±9이며, 우변은 0 이상이어야 한다.
- [ ] **Step 4: 다시 실행해서 통과 확인.** `npm test`. Expected: 모두 PASS.
- [ ] **Step 5: 커밋.** `feat: 관문 문제 생성 모델 — 5단계 숫자 범위, 유형 섞기, 단계 조절`

### Task 2: 이야기 문제 생성 (`stories.js`)

**Files:**
- Create: `src/gate/stories.js`, `src/gate/stories.test.js`
- Modify: `src/gate/problems.js` (story 연결)

**Interfaces:**
- Consumes: `pickPair`, `randInt` (Task 1)
- Produces:
  - `josa(word: string, pair: '을/를' | '이/가' | '은/는' | '와/과'): string`: 단어 끝 글자의 받침 유무로 조사를 고른다. 단어와 조사를 붙여서 돌려준다.
  - `TEMPLATES: { id: string, situation: 'join'|'more'|'takeaway'|'diff'|'groups', op: 'add'|'sub'|'mul', minLevel: number, text: string }[]`
    - 총 20~25개, 상황마다 4~5개. groups는 `minLevel 4`다.
    - `text`의 자리표시자는 `{who}` `{who2}` `{thing}` `{a}` `{b}`이고, 조사가 붙는 곳은 `{thing:을/를}`처럼 쓴다.
  - `THINGS`(15~20개: 사탕, 딸기, 레고 블록, 공룡 스티커, 구슬, 바나나 …), `WHO`(진이, 아빠, 엄마, 친구, 원숭이, 코끼리, 앵무새 …)
  - `makeStory(level, rng, recent: string[]): { text: string, answer: number, templateId: string }`
    - `recent`에 있는 id와 `minLevel > level`인 틀은 제외하고 고른다. 후보가 없으면 recent 제한만 푼다.
    - 숫자 규칙:
      - add는 `pickPair`의 a, b를 쓴다.
      - sub는 a+b와 b를 쓴다. diff는 큰 수와 작은 수를 쓴다.
      - groups는 a ∈ 2..5, b ∈ 2..5이고 답은 a×b다.
  - `pushRecent(recent: string[], id: string, max = 10): string[]`: 새 배열을 돌려준다.

- [ ] **Step 1: 실패하는 테스트 작성** (`src/gate/stories.test.js`)
  - `josa: 사탕→사탕을, 바나나→바나나를, 레고 블록→레고 블록을, 진이→진이가, 원숭이→원숭이는, 딸기→딸기와`
  - `TEMPLATES 20~25개, 상황 5종 각 4~5개, id 중복 없음`
  - `makeStory L4/L5 x 500회: 결과 text에 '{'와 '}' 없음, answer ≥ 0`
  - `makeStory 결과 text에 들어간 숫자들(정규식 \d+)로 op 계산 = answer` (템플릿 op를 테스트에서 id로 조회)
  - `makeStory를 30번 연속 호출하며 pushRecent로 갱신: 어떤 연속 10개 안에도 templateId 중복 없음`
  - `level 3 이하에서는 groups 틀이 나오지 않음`
- [ ] **Step 2: 실행해서 실패 확인.** `npm test`. Expected: stories 관련 FAIL.
- [ ] **Step 3: `stories.js` 구현.** 문구는 구현자가 쓰되, 각 문장은 질문으로 끝나야 한다(예: "모두 몇 개일까요?"). `problems.js`의 `kindsForLevel` L4·L5에 `'story'`를 넣고, `makeRound`에서 `makeStory`와 `pushRecent`를 연결한다. story Problem은 `{ kind:'story', parts:null, text, answer, input:'pad', templateId }`다.
- [ ] **Step 4: 다시 실행해서 통과 확인.** `npm test`. Expected: 모두 PASS. Task 1의 makeRound 테스트에서 story 최대 2개 조건도 통과해야 한다(Task 1 테스트에 `story ≤ 2` 단언 추가).
- [ ] **Step 5: 커밋.** `feat: 관문 이야기 문제 생성 — 문장 틀 5상황, 조사 처리, 최근 10개 반복 방지`

### Task 3: 관문 화면 교체 (`mathGate.js`, `styles.css`)

**Files:**
- Create: `src/gate/store.js`, `src/gate/store.test.js`
- Modify: `src/gate/mathGate.js` (`makeProblems`는 삭제하고 Task 1·2 모델을 사용), `src/styles.css` (관문 섹션 `.mgate-*`)

**Interfaces:**
- Consumes: `makeRound`, `checkAnswer`, `nextLevel`, `START_LEVEL`, `LEVEL_MIN`, `LEVEL_MAX` (Task 1·2)
- Produces (`store.js`, storage 인자를 주입해 테스트할 수 있게 한다):
  - `loadLevel(storage = globalThis.localStorage): number`: 정수 1..5가 아니거나 예외가 나면 `START_LEVEL`
  - `saveLevel(level, storage?)`
  - `loadRecent(storage?): string[]`: JSON 문자열 배열이 아니거나 예외가 나면 `[]`
  - `saveRecent(list, storage?)`
  - 모든 함수는 try/catch로 감싸 예외를 밖으로 던지지 않는다.

- [ ] **Step 1: 실패하는 테스트 작성** (`src/gate/store.test.js`). Map 기반 가짜 storage와 항상 throw하는 storage를 쓴다.
  - `loadLevel: '4'→4, 'abc'→3, '9'→3, '0'→3, 없음→3, throw→3`
  - `loadRecent: '["s1","s2"]'→['s1','s2'], '{bad'→[], '[1,2]'→[], throw→[]`
  - `saveLevel/saveRecent가 throw storage에서 예외를 내지 않음`
- [ ] **Step 2: 실행해서 실패 확인.** `npm test`
- [ ] **Step 3: `store.js` 구현 → `npm test` 통과 확인**
- [ ] **Step 4: `mathGate.js` 화면 변경** (시안 "퀴즈 A" 참고)
  - 제목: `문제 5개를 풀면 게임 시작!`. 우상단에 `N단계` 배지(`.mgate-level`)를 둔다.
  - 점 5개(`.mgate-dots`) 대신 유형 칩 5개(`.mgate-chips > .chip`)를 둔다. 각 칩에 `KIND_LABEL`을 쓰고, 상태 클래스는 `on`(맞힘), `cur`(현재)다.
  - 문제 표시:
    - `parts`가 있으면 토큰으로 렌더하고, `'?'` 자리에 ansBox를 둔다. 크기 비교의 답 자리는 `○` 테두리 상자이고, 고르면 기호를 표시한다.
    - 이야기 문제면 `.mgate-story`에 `text`를 쓰고, 그 아래 `답: [ansBox]`를 둔다.
  - 입력:
    - `input === 'compare'`이면 숫자패드를 숨기고 `<` `=` `>` 큰 버튼 3개(`.mgate-cmp`, 각 높이 ≥ 64px)를 보여준다. 누르면 즉시 채점한다.
    - 키보드: 크기 비교 문제에서는 `<`, `>`, `=` 키가 답이 된다. 다른 문제에서는 지금처럼 `=`와 Enter가 확인이다.
  - 틀린 제출은 `wrongCount`로 센다(크기 비교 포함). 틀리면 지금처럼 흔들고 같은 문제를 다시 푼다.
  - mount할 때 `loadLevel`과 `loadRecent`를 읽어 `makeRound`를 호출하고, 갱신된 recent를 바로 `saveRecent`한다.
  - 성공하면 `saveLevel(nextLevel(level, wrongCount))`를 하고, 폭죽과 `onPass()`는 지금처럼 둔다.
  - ansBox 입력은 최대 4자리를 유지한다(L5 답 ≤ 998).
- [ ] **Step 5: CSS.** 칩·배지·이야기 문장(글자 크기 ≥ 22px, 줄바꿈 허용)·비교 버튼 스타일을 추가한다. 쓰지 않게 된 `.mgate-dots` 규칙은 삭제한다. 기존 `@media (max-width: 700px)` 세로 배치는 유지한다.
- [ ] **Step 6: 수동 확인.** `npm test`가 PASS하고 `npm run build`가 성공해야 한다. 이어서 `npm run dev`로 확인한다.
  - (a) 칩 5개와 단계 배지가 보인다.
  - (b) 크기 비교 문제에서 `<` `=` `>` 버튼이 나오고, PC 키보드 `=`가 답으로 처리된다.
  - (c) 한 번도 안 틀리고 통과한 뒤 새로고침하면 배지가 +1 되어 있다.
  - (d) DevTools에서 `localStorage.setItem('jgw.gate.level','abc')`를 넣고 새로고침하면 3단계로 시작한다.
  - (e) 폭죽이 터진 뒤 허브로 넘어간다.
- [ ] **Step 7: 커밋.** `feat: 덧셈 관문을 섞어 풀기 + 단계 자동 조절로 개편`

### Task 4: 허브 고르기 규칙 + 마지막 게임 기록 (`picks.js`, `router.js`)

**Files:**
- Create: `src/hub/picks.js`, `src/hub/picks.test.js`
- Modify: `src/router.js` (게임 mount 직후 기록)

**Interfaces:**
- Produces:
  - `LAST_GAME_KEY = 'jgw.lastGame'`, `DEFAULT_CONTINUE_ID = 'jungle'`
  - `isDuo(game): boolean`: `game.tags`에 `'2인 대전'`이 있으면 true. registry를 수정하지 않고 기존 태그를 쓴다(설계서의 "players 플래그"를 이것으로 대신한다).
  - `dayIndex(date: Date): number`: 로컬 날짜 기준 정수. 같은 날이면 같은 값이다.
  - `pickHub(games, { lastId: string | null, date: Date }): { cont: { game, resumed: boolean }, today: game, duo: game | null }`
    - cont: lastId가 games에 있으면 그 게임과 `resumed: true`다. 없으면 `DEFAULT_CONTINUE_ID` 게임, 그것도 없으면 `games[0]`이고 `resumed: false`다.
    - today: cont를 뺀 게임 중 `dayIndex % n`번째다.
    - duo: cont와 today를 뺀 2인 게임 중 `dayIndex % n`번째이고, 후보가 없으면 null이다.
  - `formatDate(date): string`: `'12월 14일 일요일'` 형식
  - `recordLastGame(id, storage = globalThis.localStorage)`와 `readLastGame(storage?): string | null`: try/catch로 감싼다.

- [ ] **Step 1: 실패하는 테스트 작성** (`src/hub/picks.test.js`). 가짜 games 배열로 쓴다(id a~f, 그중 e·f는 tags `['2인 대전']`).
  - `lastId가 있으면 cont=그 게임, resumed=true`
  - `lastId가 없는 id('jungle' 없음)면 cont=games[0], resumed=false` / `games에 jungle이 있으면 cont=jungle`
  - `today !== cont, duo !== cont, duo !== today, duo는 isDuo`
  - `같은 날 다른 시각 → 같은 today/duo; 다음 날 → dayIndex +1`
  - `2인 게임이 cont/today뿐이면 duo=null`
  - `formatDate(new Date(2026, 11, 14)) === '12월 14일 일요일'`
  - `readLastGame: throw storage → null`
- [ ] **Step 2: 실행해서 실패 확인.** `npm test`
- [ ] **Step 3: `picks.js` 구현**
- [ ] **Step 4: `router.js` 수정.** `currentUnmount = mod.mount(container)` 바로 다음에 `recordLastGame(route.id)`를 호출한다.
- [ ] **Step 5: 확인.** `npm test`가 PASS해야 한다.
- [ ] **Step 6: 커밋.** `feat: 허브 고르기 규칙(이어서 하기·오늘 추천·2인 게임)과 마지막 게임 기록`

### Task 5: 허브 화면 교체 (`hub.js`, `styles.css`)

**Files:**
- Modify: `src/hub/hub.js`, `src/styles.css` (허브 섹션, 약 69~290행: `.hub-header`, `.hero*`, `.lib*`, `.game-card`, `.card-*`)

**Interfaces:**
- Consumes: `pickHub`, `readLastGame`, `formatDate` (Task 4), registry의 `games`, `genericCover`, 각 게임 `cover(uid)`, `title`, `tagline`, `desc`, `accent`
- Produces: `mountHub(container) → unmount` (계약 동일)

- [ ] **Step 1: 마크업 교체** (시안 "허브 A 수정안" 참고, 다크 테마 유지)
  - 헤더 `.hub-header`: 왼쪽에 `◆ JIN GAME WORLD`, 오른쪽에 `formatDate(new Date())`를 둔다. 인사 멘트는 넣지 않는다.
  - `.hub-top` 행:
    - `.cont-card`(큰 카드, `data-id`): 배경은 cover 전체이고 아래쪽에 어두운 그라데이션을 깐다. 배지는 resumed면 `지난번에 하던 게임`, 아니면 `처음 해 볼까?`이다. 제목, tagline을 넣고, 버튼 문구는 resumed면 `이어서 하기`, 아니면 `시작하기`다.
    - 오른쪽 `.mini-card` 2개(`data-id`): 라벨 `오늘 해 볼까?` / `둘이서 같이`, 작은 cover, 제목, `desc`. duo가 null이면 그 카드를 생략한다.
  - `모든 게임` 제목과 `.tile-grid`: 모든 게임을 타일(cover와 이름)로 보여준다. 각 타일에 `data-id`를 둔다.
  - 클릭 처리는 지금처럼 이벤트 위임(`[data-id]` → `location.hash`)이다.
- [ ] **Step 2: CSS 교체.** 쓰지 않게 된 `.hero*`, `.lib*`, `.game-card`, `.card-*`, `.btn-play` 규칙은 삭제한다.
  - `.tile-grid`: `grid-template-columns: repeat(auto-fill, minmax(150px, 1fr))`. iPad 가로에서 6열 근처가 된다.
  - `.hub-top`: 가로 2단(큰 카드 1.7 : 작은 카드 1). `@media (max-width: 760px)`에서는 세로로 쌓는다(분할 화면·세로 모드).
  - 터치 대상은 ≥ 44px이고, safe-area 여백을 유지한다.
- [ ] **Step 3: 확인.** `npm test`가 PASS하고 `npm run build`가 성공해야 한다. 이어서 `npm run dev`로 확인한다.
  - (a) 처음(기록 없음)에는 큰 카드에 첫 게임과 `시작하기`가 나온다(main에는 정글이 없음).
  - (b) 아무 게임에 들어갔다가 허브로 돌아오면 큰 카드가 그 게임과 `이어서 하기`로 바뀐다.
  - (c) 오늘 추천과 둘이서 같이가 큰 카드와 겹치지 않는다.
  - (d) 브라우저 폭을 700px로 줄이면 위 행이 세로로 쌓이고 타일 열 수가 줄어든다.
  - (e) 헤더 날짜가 맞다.
- [ ] **Step 4: 문서.**
  - `CLAUDE.md` Architecture에 관문 모델(`src/gate/numbers.js`·`stories.js`·`problems.js`·`store.js`)과 허브 `picks.js`를 한 단락씩 넣는다.
  - `Commands`의 "테스트 러너는 아직 없음" 줄을 `npm test` 설명으로 바꾼다.
  - `DEVLOG.md`에 `## 2026-12-14` 아래 `### 관문·허브 개편` 항목을 번호 없이 추가한다.
    - main의 DEVLOG는 #37까지 있고, 정글 브랜치는 #44까지 있다. 번호는 두 브랜치를 합칠 때 정리한다.
- [ ] **Step 5: 커밋.** `feat: 허브를 이어서 하기 + 추천 + 전체 타일 레이아웃으로 개편`
