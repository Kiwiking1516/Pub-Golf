import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { GameMode, TabType, Hole, GameState, CityId, RegionId } from '@/types/game';
import { decodeCourse } from '@/utils/courseShare';
import { getDefaultHoles, assignDefaultRules } from '@/data/courses';
import { generateRandomCourse, calculateTotalPar } from '@/data/pubs';
import { getRulesForCity } from '@/data/rules';
import { getCityById } from '@/data/cities';
import { HoleFlag } from '@/types/game';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { save } from '@/utils/storage';

const STORAGE_KEY = 'pubgolf-state';

const REMOVED_RULE_IDS = new Set(['mass-upgrade']);

/** Changing region or city invalidates everything below it, players included. */
const DISCARD_ALL = {
  players: [] as string[], holes: [] as Hole[], scores: {}, penalties: {},
  currentHole: 0, activeTab: 'spieler' as TabType, gameStarted: false,
  surpriseMode: false, isCustomCourse: false,
} satisfies Partial<GameState>;

/** Changing mode rebuilds the course but keeps the people playing it. */
const DISCARD_COURSE = {
  scores: {}, penalties: {}, currentHole: 0,
  activeTab: 'spieler' as TabType, gameStarted: false, isCustomCourse: false,
} satisfies Partial<GameState>;

function loadState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Backwards-compat: ensure newer fields exist on saves from older builds.
      // Alcohol-free mode is the default for any user who has not yet made an explicit choice.
      if (typeof parsed.alcoholFreeMode !== 'boolean') parsed.alcoholFreeMode = true;
      if (typeof parsed.isCustomCourse !== 'boolean') parsed.isCustomCourse = false;
      // Saves from before `screen` existed: derive it from how far they got, so
      // a returning player lands back where they were instead of at the start.
      if (!parsed.screen) {
        parsed.screen =
          parsed.mode && Array.isArray(parsed.holes) && parsed.holes.length ? 'game'
          : parsed.city ? 'mode'
          : parsed.region ? 'city'
          : 'region';
      }
      // A city this build doesn't know, or a game without holes, renders nothing.
      if (parsed.city && !getCityById(parsed.city)) parsed.screen = 'region';
      if (parsed.screen === 'game' && !parsed.holes?.length) parsed.screen = 'mode';
      // Strip rules that have since been removed from the catalogue
      if (Array.isArray(parsed.holes)) {
        parsed.holes = parsed.holes.map((h: Hole) => ({
          ...h,
          activeRules: Array.isArray(h.activeRules)
            ? h.activeRules.filter(id => !REMOVED_RULE_IDS.has(id))
            : [],
        }));
      }
      return parsed;
    }
  } catch { /* ignore storage errors */ }
  return {
    screen: 'region',
    region: null,
    city: null,
    mode: null,
    players: [],
    holes: [],
    scores: {},
    penalties: {},
    currentHole: 0,
    activeTab: 'spieler',
    gameStarted: false,
    surpriseMode: false,
    alcoholFreeMode: true,
    isCustomCourse: false,
  };
}

interface PendingImport {
  city: CityId;
  mode: GameMode;
  holes: Hole[];
}

interface GameContextType extends GameState {
  setRegion: (region: RegionId) => void;
  clearRegion: () => void;
  setCity: (city: CityId) => void;
  clearCity: () => void;
  setMode: (mode: GameMode) => void;
  clearMode: () => void;
  setCustomHoles: (holes: Hole[], source?: 'builder' | 'import') => void;
  shuffleCourse: () => void;
  addPlayer: (name: string) => boolean;
  removePlayer: (name: string) => void;
  updateHole: (index: number, hole: Hole) => void;
  resetCourse: () => void;
  randomizeRules: () => void;
  clearAllRules: () => void;
  rollRuleForHole: (holeIndex: number) => string | null;
  removeRuleFromHole: (holeIndex: number, ruleId: string) => void;
  setSurpriseMode: (on: boolean) => void;
  setAlcoholFreeMode: (on: boolean) => void;
  setScore: (player: string, holeIndex: number, score: number) => void;
  setPenalty: (player: string, holeIndex: number, count: number) => void;
  setCurrentHole: (h: number) => void;
  setActiveTab: (tab: TabType) => void;
  startGame: () => void;
  resetGame: () => void;
  getPlayerTotal: (player: string) => number;
  getPlayerTotalPar: (player: string) => number;
  getPlayerHolesPlayed: (player: string) => number;
  isGreenMode: boolean;
  pendingImport: PendingImport | null;
  clearPendingImport: () => void;
}

type GameContextGlobal = typeof globalThis & {
  __pubgolf_game_context__?: React.Context<GameContextType | null>;
};

const globalGameContext = globalThis as GameContextGlobal;
const GameContext = globalGameContext.__pubgolf_game_context__ ?? createContext<GameContextType | null>(null);
globalGameContext.__pubgolf_game_context__ = GameContext;

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GameState>(loadState);
  const { t } = useLanguage();
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const initialAssertChecked = useRef(false);

  // Dev-mode assertion: the first GameContext value must default to
  // alcoholFreeMode === true.
  useEffect(() => {
    if (initialAssertChecked.current) return;
    initialAssertChecked.current = true;
    if (import.meta.env?.DEV && state.alcoholFreeMode !== true) {
      // eslint-disable-next-line no-console
      console.warn(
        '[GameContext] Expected alcoholFreeMode === true on first render, got:',
        state.alcoholFreeMode,
      );
    }
  }, [state.alcoholFreeMode]);

  // Reads on mount and again when a link is pasted into the running app.
  useEffect(() => {
    const readCourseParam = () => {
      // Read ?course= from either the standard query string or from the
      // hash portion (HashRouter format: #/?course=...)
      let courseParam: string | null = null;
      const search = window.location.search;
      if (search) {
        courseParam = new URLSearchParams(search).get('course');
      }
      if (!courseParam) {
        const hash = window.location.hash || '';
        const qIdx = hash.indexOf('?');
        if (qIdx !== -1) {
          courseParam = new URLSearchParams(hash.substring(qIdx + 1)).get('course');
        }
      }
      if (courseParam) {
        const decoded = decodeCourse(courseParam);
        if (decoded) setPendingImport(decoded);
        else toast.error(t('course.invalidLink'), { id: 'invalid-link' });
        // Strip the course param from the URL while preserving hash route
        const hash = window.location.hash || '';
        const qIdx = hash.indexOf('?');
        const cleanHash = qIdx !== -1 ? hash.substring(0, qIdx) : hash;
        window.history.replaceState({}, '', window.location.pathname + cleanHash);
      }
    };
    readCourseParam();
    window.addEventListener('hashchange', readCourseParam);
    return () => window.removeEventListener('hashchange', readCourseParam);
  }, [t]);

  const clearPendingImport = useCallback(() => setPendingImport(null), []);

  useEffect(() => {
    if (!save(STORAGE_KEY, JSON.stringify(state))) toast.error(t('storage.failed'), { id: 'storage' });
  }, [state, t]);

  const update = useCallback((partial: Partial<GameState>) => {
    setState(prev => ({ ...prev, ...partial }));
  }, []);

  // --- Navigation -----------------------------------------------------------
  // `clear*` move the screen only. They never discard the game — that is what
  // the explicit reset buttons are for. `set*` discard downstream state only
  // when the selection actually changes, so back-then-forward is lossless.

  const setRegion = useCallback((region: RegionId) => {
    setState(prev => prev.region === region
      ? { ...prev, screen: 'city' }
      : { ...prev, screen: 'city', region, city: null, mode: null, ...DISCARD_ALL });
  }, []);

  const clearRegion = useCallback(() => {
    setState(prev => ({ ...prev, screen: 'region' }));
  }, []);

  const setCity = useCallback((city: CityId) => {
    setState(prev => prev.city === city
      ? { ...prev, screen: 'mode' }
      : { ...prev, screen: 'mode', city, mode: null, ...DISCARD_ALL });
  }, []);

  const clearCity = useCallback(() => {
    setState(prev => ({ ...prev, screen: 'city' }));
  }, []);

  // Guard reads `prev`, not the render-time closure: a shared-course import
  // calls setCity() and setMode() in the same handler, so `state.city` is still
  // null here on a first-time recipient and would drop the mode silently.
  const setMode = useCallback((mode: GameMode) => {
    setState(prev => {
      if (!prev.city) return prev;
      // Re-entering the mode already in play resumes it. Only a genuinely
      // different mode (or a missing course) rebuilds and discards scores.
      if (prev.mode === mode && prev.holes.length > 0) {
        return { ...prev, screen: 'game' };
      }
      return {
        ...prev,
        screen: 'game',
        mode,
        holes: getDefaultHoles(prev.city, mode),
        ...DISCARD_COURSE,
      };
    });
  }, []);

  const clearMode = useCallback(() => {
    setState(prev => ({ ...prev, screen: 'mode' }));
  }, []);

  const setCustomHoles = useCallback((holes: Hole[], source?: 'builder' | 'import') => {
    update({ holes, scores: {}, penalties: {}, currentHole: 0, gameStarted: false, activeTab: 'spieler', isCustomCourse: source !== undefined });
  }, [update]);

  const shuffleCourse = useCallback(() => {
    if (!state.city || !state.mode) return;
    const holeCount = state.mode === 'biergolf' ? 18 : 9;
    const randomPubs = generateRandomCourse(state.city, holeCount);

    // Pick random rules: ~40% of holes get 1 rule
    const eligibleRules = getRulesForCity(state.city).filter(r => r.id !== 'doppeltes-loch');
    const shuffledRules = [...eligibleRules].sort(() => Math.random() - 0.5);
    let ruleIdx = 0;

    const newHoles: Hole[] = randomPubs.map((pub, i) => {
      // Assign flags: first = signature, last = finale, one random middle = turn
      let flags: HoleFlag[] = [];
      if (i === 0) flags = ['signature'];
      else if (i === randomPubs.length - 1) flags = ['finale'];

      // ~40% chance for a rule on non-first/last holes
      const activeRules: string[] = [];
      if (i > 0 && i < randomPubs.length - 1 && Math.random() < 0.4 && ruleIdx < shuffledRules.length) {
        activeRules.push(shuffledRules[ruleIdx].id);
        ruleIdx++;
      }

      return {
        name: pub.name,
        drink: pub.drink,
        par: pub.suggestedPar,
        time: `${11 + Math.floor(i * 0.75)}:${(i % 2 === 0) ? '00' : '30'}`,
        flags,
        activeRules,
        lat: pub.lat,
        lng: pub.lng,
        barId: pub.id,
      };
    });

    // Add 'turn' flag to a random middle hole
    const middleIndices = newHoles
      .map((_, i) => i)
      .filter(i => i > 0 && i < newHoles.length - 1 && newHoles[i].flags.length === 0);
    if (middleIndices.length > 0) {
      const turnIdx = middleIndices[Math.floor(Math.random() * middleIndices.length)];
      newHoles[turnIdx].flags = ['turn'];
    }

    // Randomly make one hole 'doppeltes-loch' (special double-score)
    const doubleCandidate = middleIndices.filter(i => newHoles[i].activeRules.length === 0);
    if (doubleCandidate.length > 0 && Math.random() < 0.5) {
      const dIdx = doubleCandidate[Math.floor(Math.random() * doubleCandidate.length)];
      newHoles[dIdx].activeRules.push('doppeltes-loch');
    }

    update({ holes: newHoles, scores: {}, penalties: {}, currentHole: 0, gameStarted: false });
  }, [state.city, state.mode, update]);

  // All mutators below update from `prev`, never from the render-time closure.
  // Reading `state.X` meant two calls batched into one React event handler both
  // started from the same snapshot and the second silently discarded the first.
  const addPlayer = useCallback((name: string): boolean => {
    const trimmed = name.trim().substring(0, 20);
    if (!trimmed) return false;
    const isDupe = (list: string[]) =>
      list.some(p => p.toLowerCase() === trimmed.toLowerCase());
    // Returned value reflects the list the user can actually see.
    if (isDupe(state.players)) return false;
    setState(prev => isDupe(prev.players)
      ? prev
      : { ...prev, players: [...prev.players, trimmed] });
    return true;
  }, [state.players]);

  const removePlayer = useCallback((name: string) => {
    setState(prev => {
      const scores = { ...prev.scores };
      const penalties = { ...prev.penalties };
      delete scores[name];
      delete penalties[name];
      const players = prev.players.filter(p => p !== name);
      // With nobody left the game is over, or re-adding would show no Start button.
      return { ...prev, players, scores, penalties, gameStarted: players.length > 0 && prev.gameStarted };
    });
  }, []);

  const updateHole = useCallback((index: number, hole: Hole) => {
    setState(prev => {
      const holes = [...prev.holes];
      holes[index] = hole;
      return { ...prev, holes };
    });
  }, []);

  // Must clear currentHole/scores alongside holes: a custom course can be
  // longer than the mode default (builder allows 18, biergarten default is 9),
  // and a stale currentHole indexes past the new array -> crash in GameTab.
  const resetCourse = useCallback(() => {
    setState(prev => {
      if (!prev.city || !prev.mode) return prev;
      return {
        ...prev,
        holes: getDefaultHoles(prev.city, prev.mode),
        scores: {},
        penalties: {},
        currentHole: 0,
        isCustomCourse: false,
      };
    });
  }, []);

  const setScore = useCallback((player: string, holeIndex: number, score: number) => {
    setState(prev => ({
      ...prev,
      scores: {
        ...prev.scores,
        [player]: { ...prev.scores[player], [holeIndex]: Math.max(1, score) },
      },
    }));
  }, []);

  const setPenalty = useCallback((player: string, holeIndex: number, count: number) => {
    setState(prev => ({
      ...prev,
      penalties: {
        ...prev.penalties,
        [player]: { ...prev.penalties[player], [holeIndex]: Math.max(0, count) },
      },
    }));
  }, []);

  const setCurrentHole = useCallback((h: number) => update({ currentHole: h }), [update]);
  const setActiveTab = useCallback((tab: TabType) => update({ activeTab: tab }), [update]);
  const startGame = useCallback(() => update({ gameStarted: true, activeTab: 'spiel', currentHole: 0 }), [update]);

  const randomizeRules = useCallback(() => {
    setState(prev => ({ ...prev, holes: assignDefaultRules(prev.holes.map(h => ({ ...h, activeRules: [] }))) }));
  }, []);

  const clearAllRules = useCallback(() => {
    setState(prev => ({ ...prev, holes: prev.holes.map(h => ({ ...h, activeRules: [] })) }));
  }, []);

  // Picked before setState: React does not run the updater right away when other
  // updates are pending, so a value assigned inside it cannot be returned.
  const rollRuleForHole = useCallback((holeIndex: number): string | null => {
    // ~30% chance no rule applies
    if (Math.random() < 0.3) return null;
    const hole = state.holes[holeIndex];
    if (!hole) return null;
    const usedRules = new Set(hole.activeRules);
    const available = getRulesForCity(state.city).filter(r => r.id !== 'doppeltes-loch' && !usedRules.has(r.id));
    if (available.length === 0) return null;
    const picked = available[Math.floor(Math.random() * available.length)].id;
    setState(prev => {
      const current = prev.holes[holeIndex];
      if (!current) return prev;
      const newHoles = [...prev.holes];
      newHoles[holeIndex] = { ...current, activeRules: [...current.activeRules, picked] };
      return { ...prev, holes: newHoles };
    });
    return picked;
  }, [state.holes, state.city]);

  const removeRuleFromHole = useCallback((holeIndex: number, ruleId: string) => {
    setState(prev => {
      const hole = prev.holes[holeIndex];
      if (!hole) return prev;
      const newHoles = [...prev.holes];
      newHoles[holeIndex] = { ...hole, activeRules: hole.activeRules.filter(r => r !== ruleId) };
      return { ...prev, holes: newHoles };
    });
  }, []);

  const setSurpriseMode = useCallback((on: boolean) => {
    setState(prev => {
      const holes = on ? prev.holes.map(h => ({ ...h, activeRules: [] as string[] })) : prev.holes;
      return { ...prev, surpriseMode: on, holes };
    });
  }, []);

  const setAlcoholFreeMode = useCallback((on: boolean) => {
    setState(prev => ({ ...prev, alcoholFreeMode: on }));
  }, []);

  const resetGame = useCallback(() => {
    if (state.city && state.mode) {
      update({
        scores: {}, penalties: {}, currentHole: 0,
        gameStarted: false, activeTab: 'spieler',
        holes: getDefaultHoles(state.city, state.mode),
        isCustomCourse: false,
      });
    }
  }, [state.city, state.mode, update]);

  const getPlayerTotal = useCallback((player: string): number => {
    const ps = state.scores[player] || {};
    const pp = state.penalties[player] || {};
    let total = 0;
    for (const hi of Object.keys(ps)) {
      const idx = Number(hi);
      const hole = state.holes[idx];
      // Score for a hole that no longer exists -> skip, never NaN. A NaN total
      // renders as the string "NaN" and makes the leaderboard comparator
      // return NaN, which silently scrambles the sort order.
      if (!hole) continue;
      const hasDouble = hole.activeRules.includes('doppeltes-loch');
      const diff = ps[idx] - hole.par;
      total += hasDouble ? diff * 2 : diff;
      total += (pp[idx] || 0);
    }
    return total;
  }, [state.scores, state.penalties, state.holes]);

  const getPlayerTotalPar = useCallback((player: string): number => {
    const ps = state.scores[player] || {};
    let total = 0;
    for (const hi of Object.keys(ps)) {
      total += state.holes[Number(hi)]?.par || 0;
    }
    return total;
  }, [state.scores, state.holes]);

  const getPlayerHolesPlayed = useCallback((player: string): number => {
    return Object.keys(state.scores[player] || {}).length;
  }, [state.scores]);

  const isGreenMode = state.mode === 'biergarten';

  return (
    <GameContext.Provider value={{
      ...state, setRegion, clearRegion, setCity, clearCity, setMode, clearMode, setCustomHoles, shuffleCourse,
      addPlayer, removePlayer, updateHole, resetCourse, randomizeRules, clearAllRules, rollRuleForHole, removeRuleFromHole, setSurpriseMode, setAlcoholFreeMode,
      setScore, setPenalty, setCurrentHole, setActiveTab, startGame, resetGame,
      getPlayerTotal, getPlayerTotalPar, getPlayerHolesPlayed, isGreenMode,
      pendingImport, clearPendingImport,
    }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be inside GameProvider');
  return ctx;
}
