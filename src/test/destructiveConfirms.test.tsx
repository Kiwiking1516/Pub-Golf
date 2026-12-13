import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '@/context/GameContext';
import CourseTab from '@/components/CourseTab';
import ScorecardTab from '@/components/ScorecardTab';

const hole = { name: 'Bar', drink: 'Kölsch 0,2l', par: 4, time: '12:00', flags: [], activeRules: ['doppeltes-loch'] };
const show = (ui: React.ReactElement) => {
  localStorage.setItem('pubgolf-state', JSON.stringify({
    screen: 'game', region: 'de', city: 'köln', mode: 'biergarten', players: ['Ann'], holes: [hole],
    scores: { Ann: { 0: 3 } }, penalties: {}, currentHole: 0, activeTab: 'score', gameStarted: true,
    surpriseMode: false, alcoholFreeMode: true, isCustomCourse: false,
  }));
  render(<GameProvider>{ui}</GameProvider>);
};

beforeEach(() => { localStorage.clear(); window.confirm = vi.fn(() => false); });

describe('BC4 — destructive controls ask first', () => {
  it('Surprise mode keeps the rules when cancelled', () => {
    show(<CourseTab />);
    fireEvent.click(screen.getByRole('switch'));
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem('pubgolf-state')!).holes[0].activeRules).toEqual(['doppeltes-loch']);
  });

  it('Vote again keeps the votes when cancelled', () => {
    const ranking = JSON.stringify({ votes: { Ann: 'Gaffel' }, submitted: true });
    localStorage.setItem('pubgolf-koelsch-ranking', ranking);
    show(<ScorecardTab />);
    fireEvent.click(screen.getByText('Neu abstimmen'));
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('pubgolf-koelsch-ranking')).toBe(ranking);
  });
});
