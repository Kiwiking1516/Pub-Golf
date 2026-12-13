import { describe, it, expect } from 'vitest';
import { corridorCandidates, pickSprintCourse, SprintAnchor } from '@/utils/pubSprint';
import { PUB_DATABASE } from '@/data/pubs';
import { PubLocation } from '@/types/game';

// Synthetic grid around Munich. ~0.001 lat ≈ 111 m, ~0.001 lng ≈ 78 m at this latitude.
function pub(id: string, lat: number, lng: number): PubLocation {
  return {
    id,
    city: 'München',
    name: id,
    address: 'test',
    district: 'test',
    lat,
    lng,
    type: 'kneipe',
    drink: 'Bier',
    suggestedPar: 3,
    tags: [],
  } as PubLocation;
}

const START: SprintAnchor = { lat: 48.130, lng: 11.570 };
const FINISH: SprintAnchor = { lat: 48.140, lng: 11.570 }; // ~1.1 km due north

describe('PubSprint — corridor selection', () => {
  it('orders candidates by progress along the route, never backwards', () => {
    // Deliberately supplied out of order.
    const pubs = [
      pub('c', 48.137, 11.5701),
      pub('a', 48.131, 11.5699),
      pub('b', 48.134, 11.570),
    ];

    const candidates = corridorCandidates(pubs, START, FINISH, 300);
    expect(candidates.map(c => c.pub.id)).toEqual(['a', 'b', 'c']);

    for (let i = 1; i < candidates.length; i++) {
      expect(candidates[i].t).toBeGreaterThan(candidates[i - 1].t);
    }
  });

  it('excludes pubs behind the start or beyond the finish', () => {
    const pubs = [
      pub('behind', 48.125, 11.570), // south of start
      pub('onRoute', 48.135, 11.570),
      pub('beyond', 48.145, 11.570), // north of finish
    ];

    const ids = corridorCandidates(pubs, START, FINISH, 300).map(c => c.pub.id);
    expect(ids).toEqual(['onRoute']);
  });

  it('excludes pubs further from the line than the corridor half-width', () => {
    // ~0.004 lng ≈ 300 m east at this latitude; well outside a 150 m corridor.
    const pubs = [pub('near', 48.135, 11.5705), pub('far', 48.135, 11.574)];

    const ids = corridorCandidates(pubs, START, FINISH, 150).map(c => c.pub.id);
    expect(ids).toEqual(['near']);
    expect(corridorCandidates(pubs, START, FINISH, 500).map(c => c.pub.id)).toEqual(['near', 'far']);
  });

  it('anchors the first and last holes to the extreme candidates when nothing is pinned', () => {
    const pubs = Array.from({ length: 10 }, (_, i) => pub(`p${i}`, 48.1305 + i * 0.001, 11.570));

    const candidates = corridorCandidates(pubs, START, FINISH, 300);
    const course = pickSprintCourse(candidates, 5, START, FINISH);

    expect(course).toHaveLength(5);
    expect(course[0].id).toBe(candidates[0].pub.id);
    expect(course[course.length - 1].id).toBe(candidates[candidates.length - 1].pub.id);
    // Still monotonic after the even-spread pass.
    const ts = course.map(p => candidates.find(c => c.pub.id === p.id)!.t);
    for (let i = 1; i < ts.length; i++) expect(ts[i]).toBeGreaterThan(ts[i - 1]);
  });

  it('puts a pinned start pub at hole 1, exactly once', () => {
    const pubs = Array.from({ length: 10 }, (_, i) => pub(`p${i}`, 48.1305 + i * 0.001, 11.570));
    // Pin a pub that is NOT the lowest-t candidate — p3 sits mid-route.
    const pinned = pubs[3];
    const start: SprintAnchor = { lat: pinned.lat, lng: pinned.lng, pinnedPubId: pinned.id };

    const candidates = corridorCandidates(pubs, start, FINISH, 300);
    const course = pickSprintCourse(candidates, 5, start, FINISH);

    expect(course[0].id).toBe(pinned.id);
    expect(course.filter(p => p.id === pinned.id)).toHaveLength(1);
    expect(new Set(course.map(p => p.id)).size).toBe(course.length);
  });
});

describe('pub database — no pub appears twice', () => {
  // The raw DB ships ~5.8k duplicate rows; PubSprint hit it as two consecutive
  // holes at the same address ("Two Chairmen" as both hole 8 and hole 9).
  it('has one row per physical pub', () => {
    const keys = PUB_DATABASE.map(p => `${p.city}|${p.name}|${p.lat}|${p.lng}`);
    expect(new Set(keys).size).toBe(PUB_DATABASE.length);
  });
});
