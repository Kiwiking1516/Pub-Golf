import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { GameProvider, useGame } from '@/context/GameContext';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';

const setup = () => {
  const hook = renderHook(() => ({ game: useGame(), confirmDiscard: useConfirmDiscard() }), { wrapper: GameProvider });
  act(() => hook.result.current.game.setRegion('de'));
  act(() => hook.result.current.game.setCity('münchen'));
  act(() => hook.result.current.game.setMode('biergolf'));
  return hook.result;
};

let confirm: Mock<(message?: string) => boolean>;
beforeEach(() => {
  localStorage.clear();
  confirm = vi.fn<(message?: string) => boolean>(() => false);
  window.confirm = confirm;
});
afterEach(() => vi.restoreAllMocks());

describe('AD1/BC2 — ask before discarding a game', () => {
  it('does not ask when only the preset course exists', () => {
    const r = setup();
    expect(r.current.confirmDiscard()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks once a score exists, and Cancel means no', () => {
    const r = setup();
    act(() => r.current.game.setScore('Ann', 0, 3));
    expect(r.current.confirmDiscard()).toBe(false);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('protects players only when the action drops them', () => {
    const r = setup();
    act(() => { r.current.game.addPlayer('Ann'); });
    expect(r.current.confirmDiscard()).toBe(true);
    expect(r.current.confirmDiscard(true)).toBe(false);
  });

  it.each(['builder', 'import'] as const)('asks before replacing a %s course', source => {
    const r = setup();
    act(() => r.current.game.setCustomHoles(r.current.game.holes.slice(0, 3), source));
    expect(r.current.confirmDiscard()).toBe(false);
  });
});
