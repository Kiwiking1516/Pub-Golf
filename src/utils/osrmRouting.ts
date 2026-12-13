// v2: v1 cached car routes. router.project-osrm.org is the OSRM *demo* server —
// it only hosts the driving profile and silently ignores the profile in the
// path, so /foot returned car routes (Marienplatz->Isartor: 1611 m @ 22.7 km/h
// around the pedestrian zone, vs 604 m @ 4.5 km/h on foot). Bumping the prefix
// invalidates every poisoned entry already in users' localStorage.
const CACHE_PREFIX = 'pubgolf-route-v2';
// FOSSGIS public instance — actually serves the foot profile.
// ponytail: free community service under fair-use; routes are cached
// permanently client-side. Self-host or use a keyed provider if volume grows.
const OSRM_BASE = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';

export interface WalkingRoute {
  /** GeoJSON coordinate pairs — [longitude, latitude] — as returned by OSRM */
  coordinates: [number, number][];
  /** Walking distance in metres */
  distanceMeters: number;
}

function cacheKey(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): string {
  const r = (n: number) => n.toFixed(5);
  return `${CACHE_PREFIX}-${r(from.lat)},${r(from.lng)}-${r(to.lat)},${r(to.lng)}`;
}

function readCache(key: string): WalkingRoute | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as WalkingRoute) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, data: WalkingRoute): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Silently ignore QuotaExceededError — straight-line fallback still works
  }
}

/**
 * Returns OSRM walking route between two points.
 * Checks localStorage first; writes to cache on API success.
 * Returns null on network error or if OSRM has no route.
 */
export async function fetchWalkingRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): Promise<WalkingRoute | null> {
  const key = cacheKey(from, to);
  const cached = readCache(key);
  if (cached) return cached;

  // Not AbortSignal.timeout: iOS 15, the deployment target, does not have it.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const url =
      `${OSRM_BASE}/${from.lng.toFixed(6)},${from.lat.toFixed(6)};` +
      `${to.lng.toFixed(6)},${to.lat.toFixed(6)}` +
      `?overview=full&geometries=geojson`;

    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok) return null;

    const data = await res.json();
    if (data.code !== 'Ok' || !data.routes?.[0]?.geometry?.coordinates) return null;

    const result: WalkingRoute = {
      coordinates: data.routes[0].geometry.coordinates as [number, number][],
      distanceMeters: Math.round(data.routes[0].distance as number),
    };
    writeCache(key, result);
    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
