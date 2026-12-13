import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { GameProvider, useGame } from '@/context/GameContext';
import type { Hole } from '@/types/game';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <GameProvider>{children}</GameProvider>
);

function makeHoles(n: number): Hole[] {
  return Array.from({ length: n }, (_, i) => ({
    name: `Bar ${i + 1}`,
    drink: 'Beer',
    par: 4,
    time: '20:00',
    flags: [],
    activeRules: [],
  }));
}

beforeEach(() => {
  localStorage.clear();
});

describe('F1 — shared-course join on a first-time recipient', () => {
  it('setMode applies even when setCity was queued in the same handler', () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    // Mirrors Index.tsx handleLoad(): all setters fire before any re-render.
    const shared = makeHoles(6);
    act(() => {
      result.current.setRegion('de');
      result.current.setCity('münchen');
      result.current.setMode('biergolf');
      result.current.setCustomHoles(shared, 'import');
    });

    expect(result.current.city).toBe('münchen');
    expect(result.current.mode).toBe('biergolf'); // was null -> ModeSelect -> course destroyed
    expect(result.current.holes).toHaveLength(6); // the imported course, not the default 18
    expect(result.current.holes[0].name).toBe('Bar 1');
  });
});

describe('F2 — Reset Course with a custom course longer than the mode default', () => {
  it('resets currentHole so no component indexes past the new holes array', () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    act(() => {
      result.current.setRegion('de');
      result.current.setCity('münchen');
    });
    act(() => {
      result.current.setMode('biergarten'); // default = 9 holes
    });
    act(() => {
      result.current.setCustomHoles(makeHoles(18), 'builder'); // builder allows 18
    });
    act(() => {
      result.current.setCurrentHole(11);
    });
    expect(result.current.currentHole).toBe(11);

    act(() => {
      result.current.resetCourse();
    });

    expect(result.current.holes).toHaveLength(9);
    expect(result.current.currentHole).toBe(0);
    // The exact access GameTab.tsx:50 makes — must not throw.
    expect(() =>
      result.current.holes[result.current.currentHole].flags.includes('signature'),
    ).not.toThrow();
  });
});

describe('N1 — navigating back must not destroy the game', () => {
  function startMidGame(result: { current: ReturnType<typeof useGame> }) {
    act(() => {
      result.current.setRegion('de');
      result.current.setCity('köln');
    });
    act(() => { result.current.setMode('biergolf'); });
    act(() => {
      result.current.addPlayer('Richard');
      result.current.addPlayer('Sam');
    });
    act(() => {
      result.current.setScore('Richard', 0, 4);
      result.current.setScore('Sam', 0, 3);
      result.current.startGame();
    });
    // startGame() deliberately jumps to hole 1; advance afterwards.
    act(() => { result.current.setCurrentHole(3); });
  }

  it('clearMode only changes the screen', () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    startMidGame(result);
    const holesBefore = result.current.holes.length;
    expect(holesBefore).toBeGreaterThan(0);

    act(() => { result.current.clearMode(); });

    expect(result.current.screen).toBe('mode');
    expect(result.current.players).toEqual(['Richard', 'Sam']);
    expect(result.current.holes).toHaveLength(holesBefore);
    expect(result.current.scores.Richard[0]).toBe(4);
    expect(result.current.currentHole).toBe(3);
    expect(result.current.mode).toBe('biergolf');
  });

  it('clearCity and clearRegion are navigation-only too', () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    startMidGame(result);

    act(() => { result.current.clearMode(); });
    act(() => { result.current.clearCity(); });
    expect(result.current.screen).toBe('city');
    expect(result.current.scores.Richard[0]).toBe(4);

    act(() => { result.current.clearRegion(); });
    expect(result.current.screen).toBe('region');
    expect(result.current.scores.Richard[0]).toBe(4);
    expect(result.current.holes.length).toBeGreaterThan(0);
  });

  it('back-then-forward round-trips losslessly', () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    startMidGame(result);
    const snapshot = JSON.stringify({
      holes: result.current.holes,
      scores: result.current.scores,
      players: result.current.players,
      currentHole: result.current.currentHole,
    });

    act(() => { result.current.clearMode(); });
    act(() => { result.current.clearCity(); });
    act(() => { result.current.setCity('köln'); });        // same city
    act(() => { result.current.setMode('biergolf'); });     // same mode

    expect(result.current.screen).toBe('game');
    expect(JSON.stringify({
      holes: result.current.holes,
      scores: result.current.scores,
      players: result.current.players,
      currentHole: result.current.currentHole,
    })).toBe(snapshot);
  });

  it('genuinely switching mode still rebuilds the course but keeps players', () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    startMidGame(result);

    act(() => { result.current.setMode('biergarten'); });   // different mode

    expect(result.current.mode).toBe('biergarten');
    expect(result.current.scores).toEqual({});
    expect(result.current.currentHole).toBe(0);
    expect(result.current.players).toEqual(['Richard', 'Sam']);
  });

  it('switching to a different city does discard the course', () => {
    const { result } = renderHook(() => useGame(), { wrapper });
    startMidGame(result);

    act(() => { result.current.setCity('münchen'); });

    expect(result.current.city).toBe('münchen');
    expect(result.current.holes).toEqual([]);
    expect(result.current.scores).toEqual({});
    expect(result.current.players).toEqual([]);
  });
});

describe('F6 — score totals never go NaN', () => {
  it('ignores scores for holes that no longer exist', () => {
    const { result } = renderHook(() => useGame(), { wrapper });

    act(() => {
      result.current.setRegion('de');
      result.current.setCity('münchen');
    });
    act(() => {
      result.current.setMode('biergarten'); // 9 holes
    });
    act(() => {
      result.current.addPlayer('Rich');
      result.current.setScore('Rich', 0, 3); // valid hole, par 4 -> -1
    });
    act(() => {
      result.current.setScore('Rich', 12, 6); // orphaned index, no such hole
    });

    const total = result.current.getPlayerTotal('Rich');
    expect(Number.isNaN(total)).toBe(false);
    expect(Number.isFinite(total)).toBe(true);
    // Leaderboard comparator must stay well-defined.
    expect(Number.isNaN(total - result.current.getPlayerTotal('Rich'))).toBe(false);
  });
});

describe('AD2 — a broken save opens a usable screen', () => {
  const load = (saved: object) => {
    localStorage.setItem('pubgolf-state', JSON.stringify(saved));
    return renderHook(() => useGame(), { wrapper }).result.current;
  };

  it('unknown city goes back to region select', () => {
    expect(load({ screen: 'mode', region: 'de', city: 'xx', holes: [] }).screen).toBe('region');
  });

  it('a game without holes goes back to mode select', () => {
    expect(load({ screen: 'game', region: 'de', city: 'münchen', mode: 'biergolf', holes: [] }).screen).toBe('mode');
  });
});

describe('BC7 — rolling a rule reports the rule it added', () => {
  it('even while another update is pending', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { result } = renderHook(() => useGame(), { wrapper });
    act(() => result.current.setRegion('de'));
    act(() => result.current.setCity('münchen'));
    act(() => result.current.setCustomHoles(makeHoles(2), 'builder'));
    let rolled: string | null = null;
    act(() => {
      result.current.setCurrentHole(1);
      rolled = result.current.rollRuleForHole(0);
    });
    expect(rolled).not.toBeNull();
    expect(result.current.holes[0].activeRules).toEqual([rolled]);
    vi.restoreAllMocks();
  });
});
