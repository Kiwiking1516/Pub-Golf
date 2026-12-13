import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { toast } from 'sonner';
import { GameProvider, useGame } from '@/context/GameContext';
import CourseTab from '@/components/CourseTab';
import { encodeCourse } from '@/utils/courseShare';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const hole = { name: 'Bar', drink: 'Bier', par: 4, time: '12:00', flags: [], activeRules: [] };

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); window.location.hash = ''; });

describe('AD8 — a shared link never fails silently', () => {
  it('says so when the link is broken', () => {
    window.location.hash = '#/?course=abc';
    renderHook(() => useGame(), { wrapper: GameProvider });
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('opens a link pasted into the running app', () => {
    const { result } = renderHook(() => useGame(), { wrapper: GameProvider });
    act(() => {
      window.location.hash = `#/?course=${encodeCourse([hole], 'münchen', 'biergolf')}`;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(result.current.pendingImport?.holes).toHaveLength(1);
  });
});

function openShareDialog() {
  localStorage.setItem('pubgolf-state', JSON.stringify({
      screen: 'game', region: 'de', city: 'münchen', mode: 'biergolf', players: [], holes: [hole],
      scores: {}, penalties: {}, currentHole: 0, activeTab: 'kurs', gameStarted: false,
      surpriseMode: false, alcoholFreeMode: true, isCustomCourse: false,
    }));
  render(<GameProvider><CourseTab /></GameProvider>);
  fireEvent.click(screen.getByRole('button', { name: /kurs teilen/i }));
}

describe('BC8 — copying the link never fails silently', () => {
  it('says so when the clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    openShareDialog();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /kopieren/i })); });
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

describe('Share dialog on iOS', () => {
  // A focused link is selected by iOS, and the selection swallows the tap on Copy.
  it('does not open with the link focused', () => {
    openShareDialog();
    expect(screen.getByRole('textbox')).not.toBe(document.activeElement);
  });
});
