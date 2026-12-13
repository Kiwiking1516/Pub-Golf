import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { toast } from 'sonner';
import { GameProvider, useGame } from '@/context/GameContext';
import { LanguageProvider, useLanguage } from '@/context/LanguageContext';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const quota = () => { throw new DOMException('full', 'QuotaExceededError'); };

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
afterEach(() => vi.restoreAllMocks());

describe('AD3/BC1 — a failing storage write never blanks the app', () => {
  it('the game keeps running in memory and says so', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(quota);
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
    act(() => result.current.setRegion('de'));
    expect(result.current.screen).toBe('city');
    expect(toast.error).toHaveBeenCalledWith(expect.any(String), { id: 'storage' });
  });

  it('drops cached routes and retries when the quota is full', () => {
    localStorage.setItem('pubgolf-route-v2-a', 'x');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(quota);
    renderHook(() => useGame(), { wrapper: GameProvider });
    expect(localStorage.getItem('pubgolf-route-v2-a')).toBeNull();
    expect(localStorage.getItem('pubgolf-state')).not.toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('switching language survives it too', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(quota);
    const { result } = renderHook(() => useLanguage(), { wrapper: LanguageProvider });
    act(() => result.current.setLang('en'));
    expect(result.current.lang).toBe('en');
  });
});
