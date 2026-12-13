// @vitest-environment node
// Node env on purpose: no jsdom needed, and localStorage absence is handled by
// the module's try/catch (cache no-ops, network path still exercised).
import { describe, it, expect } from 'vitest';
import { fetchWalkingRoute } from '@/utils/osrmRouting';

// Marienplatz -> Isartor, either side of the Munich Altstadt pedestrian zone.
// A car must detour around it; a pedestrian walks straight through.
const FROM = { lat: 48.1374, lng: 11.5755 };
const TO = { lat: 48.1351, lng: 11.582 };

describe('F5 — routes are walking routes, not car routes', () => {
  it('returns a pedestrian route through the pedestrian zone', async () => {
    const route = await fetchWalkingRoute(FROM, TO);

    expect(route).not.toBeNull();
    if (!route) return;

    // Car route around the zone is ~1611 m; the foot route is ~604 m.
    expect(route.distanceMeters).toBeLessThan(900);
    expect(route.coordinates.length).toBeGreaterThan(1);
  }, 30_000);
});
