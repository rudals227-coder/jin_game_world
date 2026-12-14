// 허브 innerHTML 에 넣는 문자열 이스케이프 (순수).
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(v) {
  return v == null ? '' : String(v).replace(/[&<>"']/g, (c) => MAP[c]);
}
