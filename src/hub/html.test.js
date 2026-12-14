import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from './html.js';

test('escapeHtml: 태그·따옴표·& 를 엔티티로 바꿈', () => {
  assert.equal(escapeHtml(`<b>"톰" & '제리'</b>`), '&lt;b&gt;&quot;톰&quot; &amp; &#39;제리&#39;&lt;/b&gt;');
});

test('escapeHtml: 일반 글자는 그대로, null/undefined 는 빈 문자열', () => {
  assert.equal(escapeHtml('정글 탐험'), '정글 탐험');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(null), '');
});
