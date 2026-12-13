const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Primary first; the mirrors only get a request when everything before them failed.
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

// Public Overpass answers 504/429/500 with an HTML page when out of query slots; those are
// transient. Each round tries every endpoint in order, then backs off before the next round.
// ponytail: mirrors are third-party and may lag the primary's data by minutes
export async function fetchOverpass(
  query: string,
  {
    rounds = 2,
    backoffMs = 8000,
    endpoints = OVERPASS_ENDPOINTS,
  }: { rounds?: number; backoffMs?: number; endpoints?: string[] } = {},
): Promise<{ elements?: Record<string, unknown>[] }> {
  let lastErr: unknown;
  for (let round = 1; round <= rounds; round++) {
    for (const endpoint of endpoints) {
      try {
        const res = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
          headers: { 'User-Agent': 'PubGolf/1.0', Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`Overpass HTTP ${res.status} (${new URL(endpoint).host})`);
        return await res.json();
      } catch (err) {
        lastErr = err;
      }
    }
    if (round < rounds) await sleep(backoffMs * round);
  }
  throw lastErr;
}
