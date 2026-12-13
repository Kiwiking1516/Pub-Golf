import { Hole, CityId, GameMode } from '@/types/game';
import { getCityById } from '@/data/cities';

/** Public web origin — the only one a share recipient can actually open. */
export const SHARE_ORIGIN = 'https://pub-golf-munich.vercel.app';

export function buildShareUrl(encoded: string): string {
  // In the iOS Capacitor WebView location.origin is `capacitor://localhost`,
  // so links and QR codes generated on-device were unopenable. Only reuse the
  // live origin when it is a real http(s) one (web build and local dev).
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const base = /^https?:\/\//i.test(origin) ? origin : SHARE_ORIGIN;
  return `${base}/#/?course=${encoded}`;
}

export function encodeCourse(holes: Hole[], city: CityId, mode: GameMode): string {
  const payload = {
    v: 1,
    c: city,
    m: mode,
    h: holes.map(h => [
      h.name,
      h.drink,
      h.par,
      h.lat || 0,
      h.lng || 0,
      h.barId || ''
    ]),
  };
  return btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
}

export function decodeCourse(encoded: string): { city: CityId; mode: GameMode; holes: Hole[] } | null {
  try {
    // URLSearchParams reads the "+" in base64 as a space.
    const json = decodeURIComponent(escape(atob(encoded.replace(/ /g, '+'))));
    const p = JSON.parse(json);
    if (p.v !== 1 || !getCityById(p.c) || !['biergolf', 'biergarten'].includes(p.m) || !p.h?.length) return null;
    const holes: Hole[] = p.h.map((h: Record<string, unknown>, i: number) => ({
      name: Array.isArray(h) ? h[0] : h.n,
      drink: Array.isArray(h) ? h[1] : h.d,
      par: Array.isArray(h) ? h[2] : h.p,
      time: Array.isArray(h) ? `${10 + Math.floor(i * 0.75)}:${i % 2 === 0 ? '00' : '30'}` : (h.t || '10:00'),
      flags: Array.isArray(h)
        ? (i === 0 ? ['signature'] : i === p.h.length - 1 ? ['finale'] : [])
        : (h.f || []),
      activeRules: [],
      lat: (Array.isArray(h) ? h[3] : h.la) || undefined,
      lng: (Array.isArray(h) ? h[4] : h.ln) || undefined,
      barId: (Array.isArray(h) ? h[5] : h.b) || undefined,
    }));
    if (!holes.every(h => typeof h.name === 'string' && Number.isFinite(h.par))) return null;
    return { city: p.c, mode: p.m, holes };
  } catch {
    return null;
  }
}
