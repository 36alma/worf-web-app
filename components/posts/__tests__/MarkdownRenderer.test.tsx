// @vitest-environment jsdom
import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, expect, it} from 'vitest';
import MarkdownRenderer from '../MarkdownRenderer';

afterEach(cleanup);

it('keeps the alignment that was set in the editor, and no other style', () => {
  render(<MarkdownRenderer content={'<h2 style="text-align: center">Cím</h2><p style="text-align: right">Jobbra</p><p style="position: fixed; text-align: right">Fedő</p>'} />);

  expect(screen.getByText('Cím').style.textAlign).toBe('center');
  expect(screen.getByText('Jobbra').style.textAlign).toBe('right');
  expect(screen.getByText('Fedő').getAttribute('style')).toBeNull();
});

it('lets a span set its color, but not cover the page', () => {
  render(<MarkdownRenderer content={'<span style="color: red">Piros</span> <span style="position: fixed; inset: 0; color: red">Takaró</span>'} />);

  expect(screen.getByText('Piros').style.color).toBe('red');
  expect(screen.getByText('Takaró').getAttribute('style')).toBeNull();
});

it('keeps the language of a code block, and no utility classes', () => {
  render(<MarkdownRenderer content={'<pre><code class="language-ts">kód</code></pre><p><code class="fixed inset-0">takaró</code></p>'} />);

  expect(screen.getByText('kód').className).toContain('language-ts');
  expect(screen.getByText('takaró').className).not.toMatch(/fixed|inset/);
});
