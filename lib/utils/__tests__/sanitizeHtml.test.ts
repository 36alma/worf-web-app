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

it('keeps only the harmless part of a style', () => {
  expect(sanitizeHtml('<p style="position: fixed; inset: 0; text-align: center; background-color: rgb(1, 2, 3)">x</p>')).toBe(
    '<p style="text-align: center; background-color: rgb(1, 2, 3)">x</p>'
  );
  expect(sanitizeHtml('<div style="position:fixed;color:url(https://evil.test/x)">x</div>')).toBe('<div>x</div>');
});

it('opens targeted links without an opener', () => {
  const box = document.createElement('div');
  box.innerHTML = sanitizeHtml('<a href="https://evil.test" target="named" rel="opener">x</a>');
  expect(box.querySelector('a')?.target).toBe('_blank');
  expect(box.querySelector('a')?.rel).toBe('noopener noreferrer');
});

it('drops the utility classes of the app, and keeps those of the editor', () => {
  expect(sanitizeHtml('<div class="fixed inset-0 z-50">x</div>')).toBe('<div>x</div>');
  expect(sanitizeHtml('<p class="has-text-align-center fixed">x</p>')).toBe('<p class="has-text-align-center">x</p>');
  expect(sanitizeHtml('<pre><code class="language-ts">x</code></pre>')).toBe('<pre><code class="language-ts">x</code></pre>');
});
