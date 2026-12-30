// @vitest-environment jsdom
import {act, cleanup, render} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import ThumbnailImage from '../ThumbnailImage';

const answer = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', answer);
});
afterEach(() => {
  cleanup();
  answer.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ['none', 1],
  ['failed', 1],
  ['pending', 3]
])('with the status "%s" it asks %i time(s) in five seconds', async (status, times) => {
  answer.mockImplementation(async () => ({status: 202, json: async () => ({status})}));
  const {container} = render(<ThumbnailImage fileId="f" mimeType="image/png" alt="kép" />);
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(answer).toHaveBeenCalledTimes(times);
  expect(container.querySelector('svg') !== null).toBe(status !== 'pending');
});
