/// <reference types="node" />
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITIES } from '@/data/cities';
import { allRules } from '@/data/rules';
import { getScoreInfo } from '@/utils/scoring';
import { pinSrc, venueIcon } from '@/utils/pinIcons';

const VENUES = ['brauhaus', 'kneipe', 'bar', 'biergarten', 'cocktailbar', 'irish', 'sportbar', 'szene', 'craft'];

describe('pin icons', () => {
  it('every icon the app can ask for has a file', () => {
    const names = [
      ...['players', 'course', 'game', 'map', 'score'].map(t => `tab-${t}`),
      ...VENUES.map(venueIcon),
      ...[-3, -2, -1, 0, 1, 2, 3].map(diff => getScoreInfo(4 + diff, 4).icon),
      ...['water', 'dice', 'penalty', 'signature', 'finale', 'alcoholfree'].map(m => `moment-${m}`),
      ...allRules.map(r => `rule-${r.id}`),
      ...CITIES.flatMap(c => [`city-${c.id}`, `course-${c.id}`]),
    ];
    expect(names.filter(n => !existsSync(`public${pinSrc(n)}`))).toEqual([]);
  });

  it('keeps file names ASCII and falls back for unknown venues', () => {
    expect(pinSrc('city-köln')).toBe('/emoji/city-koeln.svg');
    expect(venueIcon('nonsense')).toBe('venue-kneipe');
  });
});
