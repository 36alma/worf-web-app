import {describe, expect, it} from 'vitest';
import config from '@/tailwind.config';
import {cn} from '../cn';

const sizes = Object.keys(config.theme?.extend?.fontSize ?? {});

describe('cn', () => {
  it('knows every font size of the Tailwind config', () => {
    expect(sizes).toContain('caption');
    for (const size of sizes) {
      expect(cn(`text-${size}`, 'text-fg-muted')).toBe(`text-${size} text-fg-muted`);
      expect(cn('text-fg-muted', `text-${size}`)).toBe(`text-fg-muted text-${size}`);
      expect(cn('text-sm text-fg', `text-${size}`)).toBe(`text-fg text-${size}`);
      expect(cn(`text-${size}`, 'text-sm')).toBe('text-sm');
    }
  });

  it('lets the last one of two colours or two sizes win', () => {
    expect(cn('text-fg-muted', 'text-danger')).toBe('text-danger');
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });
});
