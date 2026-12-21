// @vitest-environment jsdom
import {act, cleanup, render, renderHook, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import Frozen from '@/components/ui/Frozen';
import {DIALOG_EXIT_MS, useLingering} from '../useLingering';

afterEach(cleanup);

describe('useLingering', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = (value: string | null) =>
    renderHook((props: {value: string | null}) => useLingering(props.value), {initialProps: {value}});
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  it('is empty until something is opened', () => {
    const {result, rerender} = setup(null);
    expect(result.current).toBeNull();
    rerender({value: 'report.pdf'});
    expect(result.current).toBe('report.pdf');
  });

  it('keeps the last value until the closing animation is over', () => {
    const {result, rerender} = setup('report.pdf');
    rerender({value: null});
    wait(DIALOG_EXIT_MS - 1);
    expect(result.current).toBe('report.pdf');
    wait(1);
    expect(result.current).toBeNull();
  });

  it('stays open when it is reopened while closing', () => {
    const {result, rerender} = setup('report.pdf');
    rerender({value: null});
    wait(DIALOG_EXIT_MS / 2);
    rerender({value: 'photo.png'});
    wait(DIALOG_EXIT_MS * 2);
    expect(result.current).toBe('photo.png');
  });

  it('treats a false flag as closed', () => {
    const {result, rerender} = renderHook((props: {open: boolean}) => useLingering(props.open), {initialProps: {open: true}});
    expect(result.current).toBe(true);
    rerender({open: false});
    expect(result.current).toBe(true);
    wait(DIALOG_EXIT_MS);
    expect(result.current).toBeNull();
  });
});

describe('Frozen', () => {
  it('keeps the last content while closed', () => {
    const {rerender} = render(
      <Frozen open>
        <p>report.pdf</p>
      </Frozen>
    );
    rerender(
      <Frozen open={false}>
        <p />
      </Frozen>
    );
    expect(screen.getByText('report.pdf')).toBeTruthy();
    rerender(
      <Frozen open>
        <p>photo.png</p>
      </Frozen>
    );
    expect(screen.getByText('photo.png')).toBeTruthy();
    expect(screen.queryByText('report.pdf')).toBeNull();
  });
});
