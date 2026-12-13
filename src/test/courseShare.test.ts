// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest';
import { buildShareUrl, SHARE_ORIGIN, encodeCourse, decodeCourse } from '@/utils/courseShare';
import type { Hole } from '@/types/game';

function setOrigin(origin: string | null) {
  if (origin === null) {
    delete (globalThis as { window?: unknown }).window;
    return;
  }
  (globalThis as { window?: unknown }).window = { location: { origin } };
}

afterEach(() => setOrigin(null));

describe('F4 — share URLs are always openable by the recipient', () => {
  it('falls back to the public origin inside the Capacitor WebView', () => {
    setOrigin('capacitor://localhost');
    const url = buildShareUrl('ABC');
    expect(url.startsWith(SHARE_ORIGIN)).toBe(true);
    expect(url).not.toContain('capacitor://');
  });

  it('rejects other non-http schemes too', () => {
    setOrigin('file://');
    expect(buildShareUrl('ABC').startsWith('https://')).toBe(true);
  });

  it('keeps the real origin on web and local dev', () => {
    setOrigin('http://localhost:8080');
    expect(buildShareUrl('ABC')).toBe('http://localhost:8080/#/?course=ABC');
    setOrigin('https://pub-golf-munich.vercel.app');
    expect(buildShareUrl('ABC')).toBe('https://pub-golf-munich.vercel.app/#/?course=ABC');
  });
});

describe('course encode/decode round-trip', () => {
  it('preserves holes, city and mode', () => {
    const holes: Hole[] = [
      { name: 'Augustiner', drink: 'Helles', par: 4, time: '20:00', flags: [], activeRules: [], lat: 48.1, lng: 11.5, barId: 'a1' },
      { name: 'Hofbräu', drink: 'Maß', par: 5, time: '21:00', flags: [], activeRules: [], lat: 48.2, lng: 11.6, barId: 'b2' },
    ];
    const decoded = decodeCourse(encodeCourse(holes, 'münchen', 'biergolf'));
    expect(decoded).not.toBeNull();
    expect(decoded!.city).toBe('münchen');
    expect(decoded!.mode).toBe('biergolf');
    expect(decoded!.holes.map(h => h.name)).toEqual(['Augustiner', 'Hofbräu']);
    expect(decoded!.holes[1].par).toBe(5);
  });

  it('returns null on garbage input instead of throwing', () => {
    expect(decodeCourse('not-base64!!')).toBeNull();
    expect(decodeCourse('')).toBeNull();
  });
});

describe('AD2 — a broken shared link is rejected, not half-loaded', () => {
  const link = (patch: object) => btoa(unescape(encodeURIComponent(
    JSON.stringify({ v: 1, c: 'münchen', m: 'biergolf', h: [['Bar', 'Beer', 4]], ...patch }),
  )));

  it('accepts a well-formed one', () => {
    expect(decodeCourse(link({}))?.holes).toHaveLength(1);
  });

  it.each([
    ['unknown city', { c: 'xx' }],
    ['unknown mode', { m: 'zzz' }],
    ['no holes', { h: [] }],
    ['hole without a name', { h: [[null, 'Beer', 4]] }],
    ['hole without a numeric par', { h: [['Bar', 'Beer', 'four']] }],
  ])('rejects %s', (_, patch) => {
    expect(decodeCourse(link(patch))).toBeNull();
  });
});

describe('BC6/AD8 — a link whose base64 contains "+" still opens', () => {
  it('survives URLSearchParams turning "+" into a space', () => {
    const hole: Hole = { name: 'Bar ~~~>>>???', drink: 'Beer', par: 4, time: '20:00', flags: [], activeRules: [] };
    const encoded = encodeCourse([hole], 'münchen', 'biergolf');
    expect(encoded).toContain('+');
    const read = new URLSearchParams('course=' + encoded).get('course')!;
    expect(decodeCourse(read)?.holes[0].name).toBe('Bar ~~~>>>???');
  });
});
