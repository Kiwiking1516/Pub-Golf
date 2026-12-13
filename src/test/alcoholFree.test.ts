import { describe, it, expect } from 'vitest';
import { neutralizeDrinkLabel } from '@/utils/alcoholFree';

/**
 * Alcohol-Free Mode is ON by default, so these strings are what a first-time user —
 * actually sees on the course screen.
 */
describe('neutralizeDrinkLabel', () => {
  it('collapses duplicates left either side of a connector', () => {
    // "pint" and "lager" are both drink tokens; the naive pass produced "Getränk of Getränk"
    expect(neutralizeDrinkLabel('Pint of Lager', true, 'de')).toBe('Getränk');
    expect(neutralizeDrinkLabel('Pint of Lager', true, 'en')).toBe('Drink');
    expect(neutralizeDrinkLabel('Pint of Guinness', true, 'en')).toBe('Drink');
  });

  it('collapses adjacent duplicates', () => {
    expect(neutralizeDrinkLabel('Craft Beer', true, 'de')).toBe('Getränk');
  });

  it('keeps the non-drink parts of a label', () => {
    expect(neutralizeDrinkLabel('Bier nach Wahl 0,5l', true, 'de')).toBe('Getränk nach Wahl 0,5l');
    expect(neutralizeDrinkLabel('Maß Hell 1,0l', true, 'de')).toBe('Getränk 1,0l');
  });

  it('is a no-op when the mode is off', () => {
    expect(neutralizeDrinkLabel('Pint of Lager', false, 'en')).toBe('Pint of Lager');
  });

  it('leaves labels with no drink tokens alone', () => {
    expect(neutralizeDrinkLabel('Hausspezialität 0,3l', true, 'de')).toBe('Hausspezialität 0,3l');
  });
});
