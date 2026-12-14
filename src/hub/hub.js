import { games, genericCover } from '../games/registry.js';
import { pickHub, readLastGame, formatDate } from './picks.js';
import { escapeHtml as esc } from './html.js';

// 허브(메인) 화면.
//   헤더: 로고 + 오늘 날짜
//   위: '이어서 하기' 큰 카드(마지막으로 연 게임) + 작은 카드 2개(오늘 해 볼까? / 둘이서 같이)
//   아래: 모든 게임 타일
// 고르기 규칙은 picks.js(순수). 카드/타일 탭 시 해당 게임 해시로 이동.
export function mountHub(container) {
  const root = document.createElement('div');
  root.className = 'hub';

  let uid = 0;
  const accentOf = (g) => esc(g.accent || '#4f8cff');
  const coverFor = (g) => (g.cover ? g.cover('c' + uid++) : genericCover(g, 'c' + uid++));
  const now = new Date();
  const { cont, today, duo } = pickHub(games, { lastId: readLastGame(), date: now });

  const contHtml = `
    <div class="cont-card" data-id="${esc(cont.game.id)}" style="--accent:${accentOf(cont.game)}">
      <div class="cont-art">${coverFor(cont.game)}</div>
      <div class="cont-body">
        <span class="cont-badge">${cont.resumed ? '지난번에 하던 게임' : '처음 해 볼까?'}</span>
        <h1 class="cont-title">${esc(cont.game.title)}</h1>
        <p class="cont-desc">${esc(cont.game.tagline || cont.game.desc)}</p>
        <button class="cont-play" data-id="${esc(cont.game.id)}">${cont.resumed ? '이어서 하기' : '시작하기'}</button>
      </div>
    </div>`;

  const miniHtml = (g, label) =>
    g
      ? `<div class="mini-card" data-id="${esc(g.id)}" style="--accent:${accentOf(g)}" tabindex="0" role="button" aria-label="${esc(label + ' ' + g.title)}">
           <div class="mini-art">${coverFor(g)}</div>
           <div class="mini-body">
             <span class="mini-label">${esc(label)}</span>
             <span class="mini-title">${esc(g.title)}</span>
             <span class="mini-desc">${esc(g.desc)}</span>
           </div>
         </div>`
      : '';

  const tilesHtml = games
    .map(
      (g) => `
      <div class="tile" data-id="${esc(g.id)}" style="--accent:${accentOf(g)}" tabindex="0" role="button" aria-label="${esc(g.title)}">
        <div class="tile-art">${coverFor(g)}</div>
        <div class="tile-name">${esc(g.title)}</div>
      </div>`
    )
    .join('');

  root.innerHTML = `
    <header class="hub-header">
      <div class="brand"><span class="brand-mark">◆</span> JIN GAME WORLD</div>
      <div class="hub-date">${formatDate(now)}</div>
    </header>
    <section class="hub-top">
      ${contHtml}
      <div class="mini-col">
        ${miniHtml(today, '오늘 해 볼까?')}
        ${miniHtml(duo, '둘이서 같이')}
      </div>
    </section>
    <section class="lib">
      <h2 class="lib-title">모든 게임</h2>
      <div class="tile-grid">${tilesHtml}</div>
    </section>`;

  // 이벤트 위임: data-id 를 가진 요소(카드/타일/버튼) 탭 → 이동
  function onClick(e) {
    const target = e.target.closest('[data-id]');
    if (!target || !root.contains(target)) return;
    location.hash = `#/game/${target.dataset.id}`;
  }
  root.addEventListener('click', onClick);

  // 키보드: 포커스된 작은 카드/타일에서 Enter·Space → 이동 (큰 카드는 안의 버튼이 담당)
  function onKeyDown(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target.closest('[role="button"][data-id]');
    if (!target || !root.contains(target)) return;
    e.preventDefault();
    location.hash = `#/game/${target.dataset.id}`;
  }
  root.addEventListener('keydown', onKeyDown);

  container.appendChild(root);

  return function unmount() {
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKeyDown);
    root.remove();
  };
}
