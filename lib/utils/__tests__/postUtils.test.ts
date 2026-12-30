import {describe, expect, it} from 'vitest';
import {getFormattedExcerpt, getPostExcerpt, stripHtml, truncateText} from '../postUtils';

describe('stripHtml', () => {
  it('keeps the words apart that blocks and line breaks separated', () => {
    expect(stripHtml('<h1>Title</h1><p>one<br>two</p><ul><li>a</li><li>b</li></ul>')).toBe('Title one two a b');
  });
  it('drops scripts and styles with their content', () => {
    expect(stripHtml('a<script type="x">alert(1)</script><style>p{}</style>b')).toBe('ab');
  });
  it('only marks where the code was', () => {
    expect(stripHtml('see <pre><b>x</b></pre> and <code>y</code>')).toBe('see [code] and [code]');
  });
  it('takes nothing', () => {
    expect(stripHtml('')).toBe('');
  });
});

describe('truncateText', () => {
  it('leaves a text that fits', () => {
    expect(truncateText('12345', 5)).toBe('12345');
    expect(truncateText('')).toBe('');
  });
  it('cuts at the last space if that is near the end, otherwise inside the word', () => {
    expect(truncateText('aaaa bbbb cc', 10)).toBe('aaaa bbbb...');
    expect(truncateText('aa bbbbbbbbbbbb', 10)).toBe('aa bbbbbbb...');
    expect(truncateText('abcdef', 3, '…')).toBe('abc…');
  });
});

describe('getPostExcerpt', () => {
  it('shows entities of a rich text as characters', () => {
    expect(getPostExcerpt('<p>&quot;R&amp;D&quot;&nbsp;&#225;&#xE1; &hellip;</p>')).toBe('"R&D" áá ...');
  });
  it('drops entities that name no character', () => {
    expect(getPostExcerpt('<p>a&#99999999;b</p>')).toBe('ab');
  });
  it('takes the marks out of Markdown', () => {
    expect(getPostExcerpt('# Title\n\n> **bold** and `x`\n\n![pic](a.png)')).toBe('Title bold and [code]');
  });
  it('takes nothing', () => {
    expect(getPostExcerpt('')).toBe('');
  });
});

describe('getFormattedExcerpt', () => {
  it('counts the words of the whole text, not of the part that is shown', () => {
    expect(getFormattedExcerpt('<p>one two three four</p>', 7)).toEqual({
      text: 'one two...',
      hasCode: false,
      hasImage: false,
      wordCount: 4
    });
  });
  it.each([
    ['<p><img src="a"></p>', {hasImage: true, hasCode: false}],
    ['![a](b.png)', {hasImage: true, hasCode: false}],
    ['<pre>x</pre>', {hasImage: false, hasCode: true}],
    ['```\nx\n```', {hasImage: false, hasCode: true}],
    ['plain', {hasImage: false, hasCode: false}]
  ])('sees what %j holds', (content, expected) => {
    expect(getFormattedExcerpt(content)).toMatchObject(expected);
  });
  it('takes nothing', () => {
    expect(getFormattedExcerpt('')).toEqual({text: '', hasCode: false, hasImage: false, wordCount: 0});
  });
});
