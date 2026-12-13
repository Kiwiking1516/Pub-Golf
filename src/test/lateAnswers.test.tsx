import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useCancellable } from '@/hooks/use-cancellable';
import { fetchWalkingRoute } from '@/utils/osrmRouting';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });

describe('AD5 — a late answer is dropped', () => {
  it('after a manual edit, a newer request, or closing the tool', () => {
    const { result, rerender } = renderHook(({ active }) => useCancellable(active), { initialProps: { active: true } });

    let current = result.current.begin();
    expect(current()).toBe(true);
    act(() => result.current.cancel());
    expect(current()).toBe(false);

    current = result.current.begin();
    const newer = result.current.begin();
    expect(current()).toBe(false);
    expect(newer()).toBe(true);

    rerender({ active: false });
    expect(newer()).toBe(false);
  });
});

describe('AD11 — walking routes without AbortSignal.timeout (iOS 15)', () => {
  const from = { lat: 48.1, lng: 11.5 };
  const to = { lat: 48.2, lng: 11.6 };

  it('still fetches, and gives up after 8 seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('AbortSignal', Object.assign(function () {}, { timeout: undefined }));
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => {
      signal = init.signal!;
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    })));

    const pending = fetchWalkingRoute(from, to);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(8000);
    expect(signal?.aborted).toBe(true);
    expect(await pending).toBeNull();
  });
});
