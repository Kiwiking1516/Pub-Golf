import { describe, it, expect } from 'vitest';
import { ALL_CITIES as CITIES, getSecondCourseInfo } from '@/data/cities';
import { getDefaultHoles } from '@/data/courses';
import { getBarsForCity } from '@/data/pubs';
import { translations } from '@/data/translations';
import { neutralizeDrinkLabel } from '@/utils/alcoholFree';
import type { GameMode, RegionId } from '@/types/game';

const REGIONS: RegionId[] = ['de', 'uk', 'pl'];
const MODES: GameMode[] = ['biergolf', 'biergarten'];

describe('every city is fully wired', () => {
  for (const city of CITIES) {
    it(`${city.id}: region, copy in both languages, second course, courses, bars`, () => {
      expect(REGIONS).toContain(city.region);
      for (const lang of ['de', 'en'] as const) {
        for (const key of ['name', 'tagline'].map(k => `city.${city.id}.${k}`)) {
          expect(translations[lang][key], `${lang} ${key}`).toBeTruthy();
        }
        for (const key of ['name', 'tagline', 'drink'].map(k => `course2.${city.id}.${k}`)) {
          expect(translations[lang][key], `${lang} ${key}`).toBeTruthy();
        }
      }
      expect(getSecondCourseInfo(city.id).name).toBeTruthy();
      for (const mode of MODES) expect(getDefaultHoles(city.id, mode).length, mode).toBeGreaterThan(0);
      expect(getBarsForCity(city.id).length).toBeGreaterThan(0);
    });
  }

  it('every region has picker copy in both languages', () => {
    for (const lang of ['de', 'en'] as const) {
      for (const r of REGIONS) {
        expect(translations[lang][`region.${r}Name`], `${lang} ${r}Name`).toBeTruthy();
        expect(translations[lang][`region.${r}Desc`], `${lang} ${r}Desc`).toBeTruthy();
        expect(translations[lang][`city.subtitle.${r}`], `${lang} subtitle.${r}`).toBeTruthy();
      }
    }
  });
});

describe('krakow', () => {
  const bars = getBarsForCity('krakow');
  const byId = new Map(bars.map(b => [b.id, b]));

  it('every hole points at a real bar with the same name', () => {
    for (const mode of MODES) {
      for (const hole of getDefaultHoles('krakow', mode)) {
        const bar = byId.get(hole.barId ?? '');
        expect(bar, `${mode}: ${hole.name} (${hole.barId})`).toBeDefined();
        expect(bar!.name).toBe(hole.name);
      }
    }
  });

  it('the two courses share no stop', () => {
    const ids = MODES.flatMap(m => getDefaultHoles('krakow', m).map(h => h.barId));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('hole drinks neutralise fully in alcohol-free mode (no Polish or brand words leak)', () => {
    for (const mode of MODES) {
      for (const hole of getDefaultHoles('krakow', mode)) {
        expect(neutralizeDrinkLabel(hole.drink, true, 'en')).toMatch(/^Drink( 0\.5l)?$/);
      }
    }
  });
});

describe('AD4 — pub ids are unique inside a city', () => {
  it.each(CITIES.map(c => c.id))('%s', city => {
    const ids = getBarsForCity(city).map(b => b.id);
    expect(ids.length - new Set(ids).size).toBe(0);
  });
});
