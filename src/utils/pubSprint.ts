import { distanceKm } from '@/data/pubs';
import { PubLocation } from '@/types/game';

/**
 * PubSprint — directional course selection.
 *
 * Every other builder in the app finishes with `optimizeRoute`, a nearest-neighbour
 * walk that zig-zags and doubles back. This module deliberately does NOT: pubs are
 * ordered by progress along the start→finish line, so hole 5 is always further along
 * than hole 4. Skipping the TSP is the entire feature.
 *
 * ponytail: straight-line geometry, so the corridor ignores rivers and rail cuttings.
 * Display-time OSRM foot routing in MapTab makes an impassable leg visible before
 * anyone walks it. Upgrade path if that isn't enough: score candidates by walking
 * distance from `fetchWalkingRoute` instead of perpendicular offset.
 */

/** One end of the sprint. `pinnedPubId` is set when the user tapped a pub rather than open map. */
export interface SprintAnchor {
  lat: number;
  lng: number;
  pinnedPubId?: string;
}

export interface SprintCandidate {
  pub: PubLocation;
  /** Progress along start→finish: 0 at the start anchor, 1 at the finish anchor. */
  t: number;
  /** Perpendicular offset from the straight line, in metres. */
  perpMeters: number;
}

const M_PER_DEG_LAT = 111_320;

/**
 * Local equirectangular projection to metres.
 * Accurate well past city scale and dependency-free; the alternative (a real
 * projection library) buys nothing over a few km.
 */
function toMetres(lat: number, lng: number, refLat: number): { x: number; y: number } {
  return {
    x: lng * M_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180),
    y: lat * M_PER_DEG_LAT,
  };
}

/**
 * Pubs that lie "on the way" from start to finish: inside the corridor and between
 * the two anchors. Returned sorted by `t` — i.e. already in walking order.
 */
export function corridorCandidates(
  pubs: PubLocation[],
  start: SprintAnchor,
  finish: SprintAnchor,
  corridorHalfWidthMeters: number,
): SprintCandidate[] {
  const refLat = (start.lat + finish.lat) / 2;
  const a = toMetres(start.lat, start.lng, refLat);
  const b = toMetres(finish.lat, finish.lng, refLat);

  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  // Start and finish on the same spot: no direction, so nothing is "on the way".
  if (lenSq === 0) return [];
  const len = Math.sqrt(lenSq);

  const out: SprintCandidate[] = [];
  for (const pub of pubs) {
    const p = toMetres(pub.lat, pub.lng, refLat);
    const apx = p.x - a.x;
    const apy = p.y - a.y;

    const t = (apx * abx + apy * aby) / lenSq;
    if (t < 0 || t > 1) continue; // behind the start or past the finish

    const perpMeters = Math.abs(apx * aby - apy * abx) / len;
    if (perpMeters > corridorHalfWidthMeters) continue;

    out.push({ pub, t, perpMeters });
  }

  return out.sort((x, y) => x.t - y.t);
}

/**
 * Choose `count` pubs from the candidates, spread evenly along the route.
 *
 * Endpoints win over the even spread: a pub the user pinned is hole 1 or the final
 * hole outright, otherwise the extreme candidate by `t` takes that slot. Middle holes
 * are binned so six of them can't land on the same busy corner — within each bin the
 * pub closest to the line wins.
 *
 * Result is always in ascending `t` order.
 */
export function pickSprintCourse(
  candidates: SprintCandidate[],
  count: number,
  start: SprintAnchor,
  finish: SprintAnchor,
): PubLocation[] {
  if (count <= 0 || candidates.length === 0) return [];
  if (candidates.length <= count) return candidates.map(c => c.pub);

  // Matched on coordinates as well as id: the source data reuses ids across
  // genuinely different pubs, so an id alone can resolve to the wrong one.
  const pinned = (anchor: SprintAnchor) =>
    anchor.pinnedPubId
      ? candidates.find(
          c => c.pub.id === anchor.pinnedPubId && c.pub.lat === anchor.lat && c.pub.lng === anchor.lng,
        )
      : undefined;

  const first = pinned(start) ?? candidates[0];
  const last = pinned(finish) ?? candidates[candidates.length - 1];

  if (count === 1) return [first.pub];

  // Both ends pinned to the same pub degenerates to a single fixed endpoint.
  const sameEnds = first.pub.id === last.pub.id;
  const used = new Set<string>(sameEnds ? [first.pub.id] : [first.pub.id, last.pub.id]);
  const middleCount = count - used.size;

  const lo = first.t;
  const hi = sameEnds ? candidates[candidates.length - 1].t : last.t;
  const span = hi - lo;

  const pool = candidates.filter(c => !used.has(c.pub.id));
  const middle: SprintCandidate[] = [];

  for (let i = 1; i <= middleCount; i++) {
    const remaining = pool.filter(c => !used.has(c.pub.id));
    if (remaining.length === 0) break;

    const centre = lo + (span * i) / (middleCount + 1);
    const halfBin = span / (2 * (middleCount + 1));
    const inBin = remaining.filter(c => c.t >= centre - halfBin && c.t <= centre + halfBin);

    // Empty bin (a gap with no pubs) → borrow the nearest unused candidate by progress.
    const pick = inBin.length
      ? inBin.reduce((best, c) => (c.perpMeters < best.perpMeters ? c : best))
      : remaining.reduce((best, c) => (Math.abs(c.t - centre) < Math.abs(best.t - centre) ? c : best));

    used.add(pick.pub.id);
    middle.push(pick);
  }

  const chosen = sameEnds ? [first, ...middle] : [first, ...middle, last];
  return chosen.sort((x, y) => x.t - y.t).map(c => c.pub);
}

/**
 * The four corners of the corridor rectangle, for drawing. Same projection as the
 * candidate filter, so what the user sees is exactly what gets searched.
 */
export function corridorPolygon(
  start: SprintAnchor,
  finish: SprintAnchor,
  corridorHalfWidthMeters: number,
): [number, number][] {
  const refLat = (start.lat + finish.lat) / 2;
  const mLng = M_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180);
  const a = toMetres(start.lat, start.lng, refLat);
  const b = toMetres(finish.lat, finish.lng, refLat);

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return [];

  // Unit vector perpendicular to the route, scaled to the corridor half-width.
  const px = (-dy / len) * corridorHalfWidthMeters;
  const py = (dx / len) * corridorHalfWidthMeters;
  const corner = (x: number, y: number, sign: 1 | -1): [number, number] => [
    (y + py * sign) / M_PER_DEG_LAT,
    (x + px * sign) / mLng,
  ];

  return [corner(a.x, a.y, 1), corner(b.x, b.y, 1), corner(b.x, b.y, -1), corner(a.x, a.y, -1)];
}

/**
 * Nearest pub within `toleranceMeters` of a tapped point, or null for open ground.
 * The caller derives the tolerance from screen pixels so it stays thumb-sized at any zoom.
 */
export function nearestPubWithin(
  pubs: PubLocation[],
  lat: number,
  lng: number,
  toleranceMeters: number,
): PubLocation | null {
  let best: PubLocation | null = null;
  let bestKm = Infinity;
  for (const pub of pubs) {
    const km = distanceKm(lat, lng, pub.lat, pub.lng);
    if (km < bestKm) {
      bestKm = km;
      best = pub;
    }
  }
  return best && bestKm * 1000 <= toleranceMeters ? best : null;
}
