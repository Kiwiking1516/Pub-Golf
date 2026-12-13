import { describe, it, expect } from 'vitest';
import { classifyType } from '@/lib/classifyType';

const t = (name: string, amenity = 'bar') => classifyType(name, { amenity });

describe('classifyType', () => {
  it('does not match short keywords inside unrelated words', () => {
    expect(t('Zaginiony Świat', 'pub')).toBe('kneipe'); // "gin"
    expect(t('Barbershop', 'pub')).toBe('kneipe');      // "hop"
    expect(t('Tapas Corner')).toBe('bar');              // "tap"
    expect(t('Ginger Bar')).toBe('bar');                // "gin" prefix of another word
  });

  it('still matches whole short keywords', () => {
    expect(t('Gin Mill')).toBe('cocktailbar');
    expect(t('The Tap House')).toBe('craft');
    expect(t('Jazz Club', 'pub')).toBe('szene');
  });

  it('still matches prefixes and plurals of longer keywords', () => {
    expect(t('Sports Bar')).toBe('sportbar');
    expect(t('Irish Pub "Pod Papugami"', 'pub')).toBe('irish');
    expect(t("Murphy's", 'pub')).toBe('irish');
    expect(t('Craftownia', 'pub')).toBe('craft');
  });

  it('does not match a phrase across name and description', () => {
    // name ends "…Garden", description starts "Bar…" — must not read as "garden bar"
    expect(classifyType('Budda Drink&Garden', { amenity: 'bar', description: 'Bar dwupiętrowy' })).toBe('bar');
  });

  it('keeps German compounds working', () => {
    expect(t('Hofbräuhaus', 'pub')).toBe('brauhaus');
    expect(t('Augustiner Bräustüberl', 'pub')).toBe('brauhaus');
  });

  it('falls back to amenity', () => {
    expect(t('Pod Wawelem', 'pub')).toBe('kneipe');
    expect(t('Space', 'nightclub')).toBe('szene');
    expect(t('Biergarten Zur Linde', 'biergarten')).toBe('biergarten');
  });
});
