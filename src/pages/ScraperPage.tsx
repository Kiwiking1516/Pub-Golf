import { useState, useCallback, useRef, useEffect } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fetchOverpass } from '@/lib/overpass';
import { classifyType } from '@/lib/classifyType';
import Glyph from '@/components/Glyph';
import PinIcon from '@/components/PinIcon';

// ─── Types ────────────────────────────────────────────────────────────────────

type Phase = 'idle' | 'geocoding' | 'geocoded' | 'scraping' | 'done' | 'error';

interface CityMatch {
  displayName: string;
  placeRank: number;
  placeRankLabel: string;
  bbox: string;
  polygonInfo: string;
  key: string;
  prefix: string;
  label: string;
}

interface ProgressEntry {
  amenity: string;
  status: 'pending' | 'fetching' | 'done' | 'error';
  count?: number;
}

interface Bar {
  id: string;
  city: string;
  name: string;
  address: string;
  district?: string;
  lat: number;
  lng: number;
  drink: string;
  par: number;
  type: string;
  tags: string[];
}

// ─── BboxMapSelector ─────────────────────────────────────────────────────────

interface BboxMapSelectorProps {
  initialBbox: string;
  onChange: (bbox: string) => void;
}

function parseBbox(b: string) {
  const [south, west, north, east] = b.split(',').map(Number);
  return { south, west, north, east };
}

function toBboxString(sw: L.LatLng, ne: L.LatLng) {
  return `${sw.lat.toFixed(4)},${sw.lng.toFixed(4)},${ne.lat.toFixed(4)},${ne.lng.toFixed(4)}`;
}

function cornerIcon(anchor: 'nw' | 'ne' | 'sw' | 'se') {
  const cursors = { nw: 'nw-resize', ne: 'ne-resize', sw: 'sw-resize', se: 'se-resize' };
  return L.divIcon({
    className: '',
    html: `<div style="
      width:14px;height:14px;
      background:#4ade80;
      border:2px solid rgba(255,255,255,0.9);
      border-radius:3px;
      cursor:${cursors[anchor]};
      box-shadow:0 1px 4px rgba(0,0,0,0.5);
    "></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function BboxMapSelector({ initialBbox, onChange }: BboxMapSelectorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<L.Map | null>(null);
  const rectRef      = useRef<L.Rectangle | null>(null);
  const swRef        = useRef<L.Marker | null>(null);
  const neRef        = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const { south, west, north, east } = parseBbox(initialBbox);
    const bounds = L.latLngBounds([south, west], [north, east]);

    const map = L.map(containerRef.current, {
      zoomControl: true,
      attributionControl: false,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(map);

    map.fitBounds(bounds, { padding: [24, 24] });

    const rect = L.rectangle(bounds, {
      color: '#4ade80',
      weight: 2,
      fillColor: '#4ade80',
      fillOpacity: 0.12,
      dashArray: '7, 5',
    }).addTo(map);
    rectRef.current = rect;

    const swMarker = L.marker([south, west], { draggable: true, icon: cornerIcon('sw') }).addTo(map);
    const neMarker = L.marker([north, east], { draggable: true, icon: cornerIcon('ne') }).addTo(map);
    swRef.current = swMarker;
    neRef.current = neMarker;

    const redraw = () => {
      const sw = swMarker.getLatLng();
      const ne = neMarker.getLatLng();
      rect.setBounds(L.latLngBounds(sw, ne));
      onChange(toBboxString(sw, ne));
    };

    swMarker.on('drag', redraw);
    swMarker.on('dragend', redraw);
    neMarker.on('drag', redraw);
    neMarker.on('dragend', redraw);

    return () => {
      map.remove();
      mapRef.current = null;
      rectRef.current = null;
      swRef.current = null;
      neRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full rounded-lg overflow-hidden border border-white/10"
      style={{ height: '260px' }}
    />
  );
}

// ─── Geocoding helpers ────────────────────────────────────────────────────────

function deriveKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9À-ɏ-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function stripDiacritics(str: string): string {
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function derivePrefix(key: string): string {
  const ascii = stripDiacritics(key).replace(/[^a-z0-9]/g, '');
  const parts = key.split('-');
  if (parts.length > 1) {
    const acronym = parts.map(p => stripDiacritics(p)[0] || '').join('').slice(0, 3);
    if (acronym.length === 3) return acronym;
  }
  return ascii.slice(0, 3);
}

async function geocodeCity(cityName: string, country?: string) {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', cityName);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '5');
  url.searchParams.set('polygon_geojson', '1');
  url.searchParams.set('addressdetails', '1');
  if (country) url.searchParams.set('countrycodes', country);
  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': 'PubGolf/1.0 (pub-golf-munich)', 'Accept-Language': 'en' },
  });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  return res.json();
}

async function suggestCities(name: string): Promise<string[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(name)}&layer=city&limit=5`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'PubGolf/1.0 (pub-golf-munich)' } });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.features ?? [])
      .filter((f: Record<string, unknown>) => {
        const props = f.properties as Record<string, string> | undefined;
        return ['city', 'town', 'municipality'].includes(props?.osm_value ?? '');
      })
      .map((f: Record<string, unknown>) => {
        const p = f.properties as Record<string, string>;
        return [p.name, p.state, p.country].filter(Boolean).join(', ');
      });
  } catch {
    return [];
  }
}

function selectBestResult(results: Record<string, unknown>[]) {
  if (!results.length) return null;
  const admin = results.filter(r =>
    r.class === 'boundary' && r.type === 'administrative' &&
    (r.geojson as Record<string, string> | undefined)?.type?.includes('Polygon') &&
    Number(r.place_rank) >= 12 && Number(r.place_rank) <= 18
  );
  if (admin.length > 0) {
    admin.sort((a, b) => Math.abs(Number(a.place_rank) - 16) - Math.abs(Number(b.place_rank) - 16));
    return admin[0];
  }
  const withPolygon = results.filter(r =>
    (r.geojson as Record<string, string> | undefined)?.type?.includes('Polygon')
  );
  return withPolygon[0] ?? results[0] ?? null;
}

function bboxFromGeoJSON(geojson: Record<string, unknown>): string | null {
  type Coord = [number, number];
  let coords: Coord[] = [];
  if (geojson.type === 'Polygon') {
    coords = (geojson.coordinates as Coord[][])[0];
  } else if (geojson.type === 'MultiPolygon') {
    for (const poly of geojson.coordinates as Coord[][][]) coords.push(...poly[0]);
  }
  if (!coords.length) return null;
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const [lng, lat] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  return `${minLat.toFixed(4)},${minLng.toFixed(4)},${maxLat.toFixed(4)},${maxLng.toFixed(4)}`;
}

function bboxFromBoundingbox(bb: string[]): string {
  const [south, north, west, east] = bb.map(Number);
  return `${south.toFixed(4)},${west.toFixed(4)},${north.toFixed(4)},${east.toFixed(4)}`;
}

// ─── Bar processing ───────────────────────────────────────────────────────────

function assignPar(type: string): number {
  const map: Record<string, number> = {
    biergarten: 5, brauhaus: 4, irish: 4,
    cocktailbar: 3, sportbar: 3, craft: 3, szene: 3, kneipe: 3, bar: 3,
  };
  return map[type] ?? 3;
}

function extractAddress(tags: Record<string, string>): string {
  const street = tags['addr:street'] ?? '';
  const number = tags['addr:housenumber'] ?? '';
  if (street) return `${number} ${street}`.trim();
  return tags['addr:full'] ?? '';
}

function extractDistrict(tags: Record<string, string>): string | undefined {
  return (
    tags['addr:suburb'] ?? tags['addr:city_district'] ??
    tags['addr:neighbourhood'] ?? tags['addr:quarter'] ?? ''
  ).toLowerCase().trim() || undefined;
}

function generateTags(type: string, tags: Record<string, string>): string[] {
  const result = [type];
  if (tags.outdoor_seating === 'yes') result.push('outdoor');
  if (tags.wheelchair === 'yes') result.push('accessible');
  if (tags.cuisine) result.push(...tags.cuisine.split(';').map(c => c.trim().toLowerCase()));
  if (tags.brewery || tags.microbrewery === 'yes') result.push('brewery');
  if (tags.food === 'yes') result.push('food');
  if (tags.real_ale === 'yes') result.push('real-ale');
  return [...new Set(result)];
}

function processElements(
  elements: Record<string, unknown>[],
  key: string,
  prefix: string,
  defaultDrink: string,
): Bar[] {
  const seen = new Set<string>();
  const bars: Bar[] = [];
  let idx = 0;

  for (const el of elements) {
    const tags = (el.tags ?? {}) as Record<string, string>;
    const name = tags.name;
    if (!name) continue;
    const lat = (el.lat ?? (el.center as Record<string, number> | undefined)?.lat) as number | undefined;
    const lng = (el.lon ?? (el.center as Record<string, number> | undefined)?.lon) as number | undefined;
    if (!lat || !lng) continue;

    const dedupeKey = `${name.toLowerCase()}-${lat.toFixed(3)}-${lng.toFixed(3)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const type = classifyType(name, tags);
    idx++;
    bars.push({
      id: `${prefix}-${String(idx).padStart(3, '0')}`,
      city: key,
      name,
      address: extractAddress(tags) || 'Address unknown',
      district: extractDistrict(tags),
      lat: Math.round(lat * 10000) / 10000,
      lng: Math.round(lng * 10000) / 10000,
      drink: defaultDrink,
      par: assignPar(type),
      type,
      tags: generateTags(type, tags),
    });
  }
  return bars;
}

// ─── Component ────────────────────────────────────────────────────────────────

const AMENITIES = ['bar', 'pub', 'biergarten', 'nightclub'] as const;

export default function ScraperPage() {
  const [cityInput, setCityInput]       = useState('');
  const [drinkInput, setDrinkInput]     = useState('Beer 0.5l');
  const [countryInput, setCountryInput] = useState('');
  const [phase, setPhase]               = useState<Phase>('idle');
  const [cityMatch, setCityMatch]       = useState<CityMatch | null>(null);
  const [suggestions, setSuggestions]   = useState<string[]>([]);
  const [progress, setProgress]         = useState<ProgressEntry[]>([]);
  const [bars, setBars]                 = useState<Bar[]>([]);
  const [cityFileJson, setCityFileJson] = useState('');
  const [errorMsg, setErrorMsg]         = useState('');
  const elementsRef = useRef<Record<string, unknown>[][]>([]); // per-amenity results, so a retry keeps what already succeeded

  // Bbox adjustment — null means use the Nominatim-detected bbox
  const [adjustedBbox, setAdjustedBbox] = useState<string | null>(null);
  const [mapKey, setMapKey]             = useState(0);

  const effectiveBbox = adjustedBbox ?? cityMatch?.bbox ?? '';
  const bboxIsAdjusted = adjustedBbox !== null && cityMatch !== null && adjustedBbox !== cityMatch.bbox;

  const reset = () => {
    setPhase('idle');
    setCityMatch(null);
    setSuggestions([]);
    setProgress([]);
    setBars([]);
    setCityFileJson('');
    setErrorMsg('');
    setAdjustedBbox(null);
    setMapKey(k => k + 1);
  };

  const resetBbox = () => {
    setAdjustedBbox(null);
    setMapKey(k => k + 1);
  };

  const handleFindCity = useCallback(async () => {
    if (!cityInput.trim()) return;
    setPhase('geocoding');
    setSuggestions([]);
    setErrorMsg('');
    setAdjustedBbox(null);

    try {
      const results = await geocodeCity(cityInput.trim(), countryInput.trim() || undefined);
      const best = selectBestResult(results);

      if (!best) {
        const sug = await suggestCities(cityInput.trim());
        setSuggestions(sug);
        setErrorMsg(`City "${cityInput.trim()}" not found.`);
        setPhase('error');
        return;
      }

      const geojson = best.geojson as Record<string, unknown> | undefined;
      let bbox: string | null = null;
      let polygonInfo = 'bounding box only';

      if (geojson?.type && String(geojson.type).includes('Polygon')) {
        bbox = bboxFromGeoJSON(geojson);
        const vertexCount = geojson.type === 'MultiPolygon'
          ? (geojson.coordinates as unknown[][][]).reduce((s, p) => s + p[0].length, 0)
          : (geojson.coordinates as unknown[][])[0].length;
        polygonInfo = `${geojson.type} (${vertexCount.toLocaleString()} vertices)`;
      }

      if (!bbox) bbox = bboxFromBoundingbox(best.boundingbox as string[]);

      const key = deriveKey(cityInput.trim());
      const prefix = derivePrefix(key);
      const placeRank = Number(best.place_rank);
      const placeRankLabel = placeRank <= 12 ? 'county/region' : placeRank <= 16 ? 'city level' : 'suburb/district';

      setCityMatch({
        displayName: String(best.display_name),
        placeRank,
        placeRankLabel,
        bbox,
        polygonInfo,
        key,
        prefix,
        label: cityInput.trim(),
      });
      setMapKey(k => k + 1);
      setPhase('geocoded');
    } catch (err) {
      setErrorMsg(`Geocoding failed: ${err instanceof Error ? err.message : String(err)}`);
      setPhase('error');
    }
  }, [cityInput, countryInput]);

  const handleScrape = useCallback(async (retryFailed: boolean) => {
    if (!cityMatch) return;
    const bbox = effectiveBbox;
    const todo = AMENITIES.map((_, i) => i).filter(i => !retryFailed || progress[i]?.status === 'error');
    if (!retryFailed) {
      elementsRef.current = [];
      setProgress(AMENITIES.map(a => ({ amenity: a, status: 'pending' })));
    }
    setPhase('scraping');

    for (const [n, i] of todo.entries()) {
      const amenity = AMENITIES[i];
      if (n > 0) await new Promise(r => setTimeout(r, 5000)); // spread load; Overpass slots are scarce
      setProgress(p => p.map((e, idx) => idx === i ? { ...e, status: 'fetching' as const } : e));
      try {
        const query = `[out:json][timeout:90];(node["amenity"="${amenity}"]["name"](${bbox});way["amenity"="${amenity}"]["name"](${bbox}););out center body;`;
        const data = await fetchOverpass(query);
        elementsRef.current[i] = data.elements ?? [];
        setProgress(p => p.map((e, idx) => idx === i ? { ...e, status: 'done' as const, count: elementsRef.current[i].length } : e));
      } catch {
        setProgress(p => p.map((e, idx) => idx === i ? { ...e, status: 'error' as const, count: 0 } : e));
      }
    }

    const processed = processElements(elementsRef.current.flat(), cityMatch.key, cityMatch.prefix, drinkInput);
    setBars(processed);

    const cityFile = {
      key: cityMatch.key,
      prefix: cityMatch.prefix,
      label: cityMatch.label,
      bbox,
      defaultDrink: drinkInput,
      scrapedAt: new Date().toISOString(),
      barCount: processed.length,
      bars: processed,
    };
    setCityFileJson(JSON.stringify(cityFile, null, 2));
    setPhase('done');
  }, [cityMatch, drinkInput, effectiveBbox, progress]);

  const handleDownload = useCallback(() => {
    if (!cityMatch || !cityFileJson) return;
    const blob = new Blob([cityFileJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cityMatch.key}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [cityMatch, cityFileJson]);

  const typeCounts = bars.reduce<Record<string, number>>((acc, b) => {
    acc[b.type] = (acc[b.type] ?? 0) + 1;
    return acc;
  }, {});

  const failed = progress.filter(p => p.status === 'error');
  const isWorking = phase === 'geocoding' || phase === 'scraping';
  const showMap = cityMatch !== null && (phase === 'geocoded' || phase === 'scraping' || phase === 'done');

  return (
    <div className="bg-deep-green overflow-y-auto" style={{ height: 'var(--app-height)' }}>
      <div className="max-w-lg mx-auto px-5 py-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-1">
            <PinIcon name="venue-kneipe" className="w-8 h-8" />
            <h1 className="text-2xl font-bold text-foreground">City Scraper</h1>
            <span className="text-xs bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 px-2 py-0.5 rounded-full font-mono">
              DEV ONLY
            </span>
          </div>
          <p className="text-sm text-foreground/60">Scrape bars for a new city via OpenStreetMap</p>
        </div>

        {/* Input form — shown in idle / error / geocoding */}
        {(phase === 'idle' || phase === 'error' || phase === 'geocoding') && (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-foreground/60 uppercase tracking-wide block mb-1">
                City Name
              </label>
              <Input
                value={cityInput}
                onChange={e => setCityInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !isWorking && handleFindCity()}
                placeholder="e.g. Bordeaux, Vienna, Prague"
                className="bg-white/5 border-white/10 text-foreground placeholder:text-foreground/30"
                disabled={isWorking}
                autoFocus
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="text-xs font-medium text-foreground/60 uppercase tracking-wide block mb-1">
                  Default Drink
                </label>
                <Input
                  value={drinkInput}
                  onChange={e => setDrinkInput(e.target.value)}
                  placeholder="Beer 0.5l"
                  className="bg-white/5 border-white/10 text-foreground placeholder:text-foreground/30"
                  disabled={isWorking}
                />
              </div>
              <div className="w-28">
                <label className="text-xs font-medium text-foreground/60 uppercase tracking-wide block mb-1">
                  Country (opt.)
                </label>
                <Input
                  value={countryInput}
                  onChange={e => setCountryInput(e.target.value)}
                  placeholder="de, gb…"
                  className="bg-white/5 border-white/10 text-foreground placeholder:text-foreground/30"
                  disabled={isWorking}
                />
              </div>
            </div>
            <Button
              onClick={handleFindCity}
              disabled={!cityInput.trim() || isWorking}
              className="w-full"
            >
              {phase === 'geocoding' ? 'Looking up…' : <>Find City <Glyph name="arrow-right" className="w-4 h-4" /></>}
            </Button>
          </div>
        )}

        {/* Error + Did you mean? */}
        {phase === 'error' && (
          <div className="mt-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
            <p className="text-red-400 font-medium text-sm">{errorMsg}</p>
            {suggestions.length > 0 && (
              <div className="mt-3">
                <p className="text-foreground/50 text-xs mb-2">Did you mean?</p>
                <ul className="space-y-1.5">
                  {suggestions.map((s, i) => (
                    <li key={i}>
                      <button
                        className="text-sm text-foreground/80 hover:text-foreground transition-colors text-left"
                        onClick={() => {
                          setCityInput(s.split(',')[0].trim());
                          setPhase('idle');
                          setSuggestions([]);
                          setErrorMsg('');
                        }}
                      >
                        • {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* City match card */}
        {cityMatch && phase !== 'idle' && phase !== 'error' && (
          <div className="mt-4 p-4 bg-white/5 border border-white/10 rounded-lg space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground leading-snug">{cityMatch.displayName}</p>
                <p className="text-xs text-foreground/40 mt-0.5">
                  Rank {cityMatch.placeRank} ({cityMatch.placeRankLabel}) · {cityMatch.polygonInfo}
                </p>
              </div>
              {phase === 'geocoded' && (
                <button
                  onClick={reset}
                  className="text-xs text-foreground/40 hover:text-foreground/70 transition-colors shrink-0 mt-0.5"
                >
                  change
                </button>
              )}
            </div>
            <div className="font-mono text-xs text-foreground/50 space-y-0.5 pt-1 border-t border-white/5">
              <div>key: <span className="text-emerald-400">{cityMatch.key}</span> · prefix: <span className="text-emerald-400">{cityMatch.prefix}</span></div>
              <div className="flex items-center gap-2 flex-wrap">
                <span>bbox: <span className={bboxIsAdjusted ? 'text-yellow-400' : 'text-emerald-400'}>{effectiveBbox}</span></span>
                {bboxIsAdjusted && (
                  <button
                    onClick={resetBbox}
                    className="text-[10px] text-foreground/40 hover:text-foreground/70 transition-colors border border-white/10 px-1.5 py-0.5 rounded"
                  >
                    reset
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Interactive map */}
        {showMap && cityMatch && (
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-xs font-medium text-foreground/50 uppercase tracking-wide">
                Scrape area
              </p>
              {phase === 'geocoded' && (
                <p className="text-xs text-foreground/35">Drag corners to adjust</p>
              )}
            </div>
            <BboxMapSelector
              key={mapKey}
              initialBbox={adjustedBbox ?? cityMatch.bbox}
              onChange={setAdjustedBbox}
            />
          </div>
        )}

        {/* Scrape button */}
        {phase === 'geocoded' && (
          <Button onClick={() => handleScrape(false)} className="w-full mt-4">
            Scrape Bars <Glyph name="arrow-right" className="w-4 h-4 ml-1.5" />
          </Button>
        )}

        {/* Overpass progress */}
        {(phase === 'scraping' || phase === 'done') && progress.length > 0 && (
          <div className="mt-4 p-4 bg-white/5 border border-white/10 rounded-lg">
            <p className="text-xs font-medium text-foreground/50 uppercase tracking-wide mb-3">
              Overpass API
            </p>
            <div className="space-y-2">
              {progress.map(p => (
                <div key={p.amenity} className="flex items-center justify-between text-sm">
                  <span className="text-foreground/70 capitalize">{p.amenity}s</span>
                  <span className={
                    p.status === 'done'     ? 'text-emerald-400 tabular-nums' :
                    p.status === 'fetching' ? 'text-yellow-400 animate-pulse' :
                    p.status === 'error'    ? 'text-red-400' :
                    'text-foreground/25'
                  }>
                    {p.status === 'done'     ? p.count :
                     p.status === 'fetching' ? '…' :
                     p.status === 'error'    ? <PinIcon name="head-warning" className="w-3.5 h-3.5" /> : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Results */}
        {phase === 'done' && cityMatch && (
          <div className="mt-4 space-y-3">
            {failed.length > 0 && (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg space-y-3">
                <p className="text-red-400 font-semibold text-sm">
                  {failed.length} of {progress.length} queries failed — result incomplete
                </p>
                <p className="text-xs text-foreground/50">
                  Missing: {failed.map(f => `${f.amenity}s`).join(', ')}. Overpass is busy; download is disabled until every query succeeds.
                </p>
                <Button onClick={() => handleScrape(true)} className="w-full">
                  Retry failed queries
                </Button>
              </div>
            )}

            {bars.length > 0 ? (
              <>
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                  <p className="text-emerald-400 font-semibold text-lg">{bars.length} bars found{failed.length > 0 ? ' (partial)' : ''}</p>
                  <p className="text-xs text-foreground/50 mt-1">
                    {Object.entries(typeCounts)
                      .sort(([, a], [, b]) => b - a)
                      .map(([t, c]) => `${t}: ${c}`)
                      .join(' · ')}
                  </p>
                </div>

                <Button onClick={handleDownload} disabled={failed.length > 0} className="w-full text-base py-5">
                  <Glyph name="arrow-down" className="w-4 h-4 mr-1.5" /> Download {cityMatch.key}.json
                </Button>

                <div className="p-4 bg-white/5 border border-white/10 rounded-lg space-y-2">
                  <p className="text-xs font-medium text-foreground/50 uppercase tracking-wide">Next steps</p>
                  <ol className="text-sm text-foreground/70 space-y-1.5 list-decimal list-inside">
                    <li>
                      Save <code className="text-emerald-400 font-mono">{cityMatch.key}.json</code>{' '}
                      to <code className="text-foreground/40 font-mono">scripts/cities/</code>
                    </li>
                    <li>
                      Run{' '}
                      <code className="bg-black/30 px-1.5 py-0.5 rounded font-mono text-emerald-400 text-xs">
                        node scripts/build-database.mjs
                      </code>
                    </li>
                    <li>
                      Wire city in{' '}
                      <code className="text-foreground/40 font-mono text-xs">src/data/cities.ts</code>
                      {' '}(tagline, accent)
                    </li>
                  </ol>
                </div>
              </>
            ) : (
              <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                <p className="text-yellow-400 font-medium text-sm">No bars found</p>
                <p className="text-xs text-foreground/50 mt-1">
                  The Overpass API may be rate-limiting. Try again in a few minutes.
                </p>
              </div>
            )}

            <button
              onClick={reset}
              className="w-full text-sm text-foreground/35 hover:text-foreground/60 transition-colors py-2"
            >
              Add another city
            </button>
          </div>
        )}

        <div className="pb-8" />
      </div>
    </div>
  );
}
