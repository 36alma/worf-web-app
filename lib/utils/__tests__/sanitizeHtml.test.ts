// @vitest-environment jsdom
import {expect, it} from 'vitest';
import {sanitizeHtml} from '../sanitizeHtml';

it.each([
  '<img src="x" onerror="alert(1)">',
  '<script>alert(1)</script>',
  '<a href="javascript:alert(1)">x</a>',
  '<svg onload="alert(1)"></svg>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>'
])('removes the script from %s', (html) => {
  expect(sanitizeHtml(html)).not.toMatch(/alert|onerror|onload|javascript:/i);
});

it.each([
  '<span data-command-type="task" data-command-id="t1">Feladat</span>',
  '<p style="text-align: center">Közép</p>',
  '<a href="https://example.test" target="_blank" rel="noopener noreferrer">link</a>',
  '<img src="data:image/png;base64,iVBORw0KGgo=" alt="kép">',
  '<ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked="checked"></label><div><p>kész</p></div></li></ul>',
  '<table style="min-width: 50px"><colgroup><col style="min-width: 25px"></colgroup><tbody><tr><td colspan="2">x</td></tr></tbody></table>'
])('keeps what the editor writes: %s', (html) => {
  const read = (value: string) => {
    const box = document.createElement('div');
    box.innerHTML = value;
    return box;
  };
  expect(read(sanitizeHtml(html)).isEqualNode(read(html))).toBe(true);
});
