import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '@/context/GameContext';
import PlayerTab from '@/components/PlayerTab';

const show = (scores: object) => {
  localStorage.setItem('pubgolf-state', JSON.stringify({
    screen: 'game', region: 'de', city: 'münchen', mode: 'biergolf', players: ['Ann'],
    holes: [{ name: 'Bar', drink: 'Bier', par: 4, time: '12:00', flags: [], activeRules: [] }],
    scores, penalties: {}, currentHole: 0, activeTab: 'spieler', gameStarted: true,
    surpriseMode: false, alcoholFreeMode: true, isCustomCourse: false,
  }));
  render(<GameProvider><PlayerTab /></GameProvider>);
};
const remove = () => fireEvent.click(screen.getByText('Ann').parentElement!.querySelector('button')!);
const saved = () => JSON.parse(localStorage.getItem('pubgolf-state')!);

beforeEach(() => localStorage.clear());

describe('BC3 — removing a player', () => {
  it('asks when the player has scores, and Cancel keeps them', () => {
    window.confirm = vi.fn(() => false);
    show({ Ann: { 0: 3 } });
    remove();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(saved().scores).toEqual({ Ann: { 0: 3 } });
    expect(saved().players).toEqual(['Ann']);
  });

  it('does not ask for an unscored player, and the last removal ends the game', () => {
    window.confirm = vi.fn(() => false);
    show({});
    remove();
    expect(window.confirm).not.toHaveBeenCalled();
    expect(saved().players).toEqual([]);
    expect(saved().gameStarted).toBe(false);
  });
});
