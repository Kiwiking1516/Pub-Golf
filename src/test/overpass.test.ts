import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchOverpass } from '@/lib/overpass';

const ok = (elements: unknown[]) => new Response(JSON.stringify({ elements }), { status: 200 });
const busy = () => new Response('<html>too busy</html>', { status: 504 });
const opts = { backoffMs: 0, endpoints: ['https://a.test/i', 'https://b.test/i'] };

afterEach(() => vi.unstubAllGlobals());

describe('fetchOverpass', () => {
  it('falls through to the mirror when the primary returns 504', async () => {
    const f = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok([1, 2]));
    vi.stubGlobal('fetch', f);
    expect((await fetchOverpass('q', opts)).elements).toHaveLength(2);
    expect(f.mock.calls[0][0]).toContain('a.test');
    expect(f.mock.calls[1][0]).toContain('b.test');
  });

  it('does not touch the mirror when the primary succeeds', async () => {
    const f = vi.fn().mockResolvedValueOnce(ok([1]));
    vi.stubGlobal('fetch', f);
    await fetchOverpass('q', opts);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('retries a second round after every endpoint failed', async () => {
    const f = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok([1]));
    vi.stubGlobal('fetch', f);
    expect((await fetchOverpass('q', opts)).elements).toHaveLength(1);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('throws the last error once all rounds and endpoints are exhausted', async () => {
    const f = vi.fn().mockImplementation(async () => busy());
    vi.stubGlobal('fetch', f);
    await expect(fetchOverpass('q', opts)).rejects.toThrow('Overpass HTTP 504 (b.test)');
    expect(f).toHaveBeenCalledTimes(4);
  });
});
