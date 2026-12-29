// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import {describe, expect, it} from 'vitest';

const css = postcss.parse(readFileSync(path.resolve(__dirname, '../globals.css'), 'utf8'));

/** Everything the `animation` shorthand may hold besides the keyframe's name. */
const NOT_A_NAME =
  /^(none|infinite|normal|reverse|alternate|alternate-reverse|forwards|backwards|both|running|paused|linear|ease|ease-in|ease-out|ease-in-out|\d.*|var\(.*|cubic-bezier\(.*|steps\(.*)$/;

const animationNames = (value: string) =>
  postcss.list.comma(value).flatMap((part) => postcss.list.space(part).filter((word) => !NOT_A_NAME.test(word)));

/** The names a selector animates with; the last matching rule wins, as in the browser. */
const animationsOf = (selector: string) => {
  let names: string[] = [];
  css.walkRules((rule) => {
    if (!rule.selectors.includes(selector)) return;
    rule.each((node) => {
      if (node.type === 'decl' && node.prop === 'animation') names = animationNames(node.value);
    });
  });
  return names;
};

describe('globals.css', () => {
  it('only uses animations that exist', () => {
    const keyframes = new Set<string>();
    css.walkAtRules('keyframes', (rule) => {
      keyframes.add(rule.params);
    });
    const missing = new Set<string>();
    css.walkDecls(/^animation(-name)?$/, (decl) => {
      for (const name of animationNames(decl.value)) if (!keyframes.has(name)) missing.add(name);
    });
    expect([...missing]).toEqual([]);
  });

  it('hides only third-party widgets, never classes of the app', () => {
    const hidden: string[] = [];
    css.walkRules((rule) => {
      const hides = rule.some((node) => node.type === 'decl' && node.prop === 'display' && node.value === 'none' && Boolean(node.important));
      if (hides) hidden.push(...rule.selectors);
    });
    // `[class*='floating']` once hid the editor's own table toolbar.
    expect(hidden.filter((selector) => /\[(class|id|style)\*=/.test(selector))).toEqual([]);
  });

  it.each(['.dialog-overlay', '.dialog-content', '.dropdown-content', '.posts-dropdown-content', '.sheet-panel', '.sidebar-overlay', '.sidebar-sheet', '.floating-panel'])(
    '%s closes with an animation of its own',
    (selector) => {
      const opening = animationsOf(selector);
      const closing = animationsOf(`${selector}[data-state='closed']`);
      expect(opening).toHaveLength(1);
      expect(closing).toHaveLength(1);
      expect(closing).not.toEqual(opening);
    }
  );

  it.each(['.dialog-overlay', '.dialog-content', '.sheet-panel', '.sidebar-overlay', '.sidebar-sheet'])(
    '%s takes no clicks while closing',
    (selector) => {
      const values: string[] = [];
      css.walkRules((rule) => {
        if (!rule.selectors.includes(`${selector}[data-state='closed']`)) return;
        rule.each((node) => {
          if (node.type === 'decl' && node.prop === 'pointer-events' && node.important) values.push(node.value);
        });
      });
      expect(values).toEqual(['none']);
    }
  );

  describe('on phones', () => {
    const phoneRules: postcss.Rule[] = [];
    css.walkAtRules('media', (media) => {
      if (media.params === '(max-width: 639px)') media.walkRules((rule) => void phoneRules.push(rule));
    });
    const isMadeTaller = (html: string) => {
      document.body.innerHTML = html;
      const control = document.querySelector('[data-control]')!;
      return phoneRules.some(
        (rule) => rule.some((node) => node.type === 'decl' && node.prop === 'min-height' && node.value === '44px') && control.matches(rule.selector)
      );
    };

    it.each([
      ['button', '<button data-control></button>'],
      ['link', '<a data-control></a>'],
      ['text field', '<input data-control type="text">'],
      ['dropdown', '<select data-control></select>'],
      ['calendar toolbar button', '<div class="fc"><button data-control class="fc-button"></button></div>']
    ])('a %s is tall enough for a finger', (_name, html) => {
      expect(isMadeTaller(html)).toBe(true);
    });

    it.each([
      ['switch', '<button data-control role="switch"></button>'],
      ['day number of the calendar', '<div class="fc"><a data-control class="fc-daygrid-day-number">24</a></div>'],
      ['event of the calendar', '<div class="fc"><a data-control class="fc-event"></a></div>'],
      ['tag of a post', '<button data-control class="post-category-badge"></button>']
    ])('a %s keeps its shape', (_name, html) => {
      expect(isMadeTaller(html)).toBe(false);
    });
  });
});
