// @vitest-environment jsdom
import {cleanup, render} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import PopOnChange from '../PopOnChange';

const animate = vi.fn();
const reduceMotion = (matches: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({matches}) as never;
};

beforeEach(() => {
  reduceMotion(false);
  animate.mockReset();
  Element.prototype.animate = animate as never;
});
afterEach(cleanup);

describe('PopOnChange', () => {
  it('pops when the value changes, not when it first appears or stays the same', () => {
    const {rerender} = render(<PopOnChange value={1}>1</PopOnChange>);
    rerender(<PopOnChange value={1}>1</PopOnChange>);
    expect(animate).not.toHaveBeenCalled();
    rerender(<PopOnChange value={2}>2</PopOnChange>);
    expect(animate).toHaveBeenCalledOnce();
  });

  it('stays still when the user asked for less motion', () => {
    reduceMotion(true);
    const {rerender} = render(<PopOnChange value={1}>1</PopOnChange>);
    rerender(<PopOnChange value={2}>2</PopOnChange>);
    expect(animate).not.toHaveBeenCalled();
  });
});
