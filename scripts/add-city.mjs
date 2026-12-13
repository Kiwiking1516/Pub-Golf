#!/usr/bin/env node
/**
 * PUB GOLF — Auto City Adder
 *
 * Looks up a city's bounding box via Nominatim (OpenStreetMap geocoding),
 * then calls scrape-city.mjs and build-database.mjs automatically.
 *
 * Usage:
 *   node scripts/add-city.mjs "City Name" ["Default Drink"] [flags]
 *
 * Flags:
 *   --no-build       Skip running build-database.mjs after scraping
 *   --dry-run        Print resolved params and Nominatim match, exit without scraping
 *   --force          Overwrite existing scripts/cities/{key}.json
 *   --country <cc>   ISO 3166-1 alpha-2 code to disambiguate (e.g. --country de)
 */

import { readdirSync, readFileSync, existsSync } from 'fs';
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CITIES_DIR = join(__dirname, 'cities');
const NOMINATIM_UA = 'PubGolf/1.0 (pub-golf-munich)';
const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org/search';

// ─── CLI Parsing ──────────────────────────────────────────────────────────────

const rawArgs = process.argv.slice(2);
const flags = { noBuild: false, dryRun: false, force: false, country: null };
const positional = [];

for (let i = 0; i < rawArgs.length; i++) {
  if (rawArgs[i] === '--no-build')     flags.noBuild = true;
  else if (rawArgs[i] === '--dry-run') flags.dryRun = true;
  else if (rawArgs[i] === '--force')   flags.force = true;
  else if (rawArgs[i] === '--country') flags.country = rawArgs[++i];
  else                                 positional.push(rawArgs[i]);
}

const [cityName, defaultDrink = 'Beer 0.5l'] = positional;
if (defaultDrink && !/^[\w\s.,%()\-'&]+$/.test(defaultDrink)) {
  console.error(`Invalid defaultDrink: "${defaultDrink}". Use alphanumeric and basic punctuation only.`);
  process.exit(1);
}

if (!cityName) {
  console.log('Usage: node scripts/add-city.mjs "City Name" ["Default Drink"] [flags]');
  console.log('');
  console.log('Flags:');
  console.log('  --no-build       Skip running build-database.mjs after scraping');
  console.log('  --dry-run        Print resolved params and Nominatim match, exit without scraping');
  console.log('  --force          Overwrite existing scripts/cities/{key}.json');
  console.log('  --country <cc>   ISO 3166-1 alpha-2 country code to disambiguate (e.g. --country de)');
  console.log('');
  console.log('Examples:');
  console.log('  node scripts/add-city.mjs "Bordeaux" "Wine 0.25l"');
  console.log('  node scripts/add-city.mjs "Springfield" --country us');
  console.log('  node scripts/add-city.mjs "Bordeaux" --dry-run');
  process.exit(0);
}

// ─── Key / Prefix Derivation ──────────────────────────────────────────────────

function deriveKey(name) {
  return name
    .toLowerCase()
    .replace(/\s+/g, '-')
    // Keep alphanumeric, hyphens, and common accented-char Unicode range
    .replace(/[^a-z0-9À-ɏ-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function stripDiacritics(str) {
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function loadExistingCities() {
  if (!existsSync(CITIES_DIR)) return [];
  return readdirSync(CITIES_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      try { return JSON.parse(readFileSync(join(CITIES_DIR, f), 'utf8')); }
      catch { return null; }
    })
    .filter(Boolean);
}

function derivePrefix(key, existingPrefixes) {
  const asciiBase = stripDiacritics(key).replace(/[^a-z0-9]/g, '');
  const taken = new Set(existingPrefixes.map(p => p.toLowerCase()));

  const candidates = [asciiBase.slice(0, 3)];

  // For hyphenated keys (e.g. new-york → nyk)
  const parts = key.split('-');
  if (parts.length > 1) {
    const acronym = parts.map(p => stripDiacritics(p)[0] || '').join('').slice(0, 3);
    if (acronym.length === 3) candidates.push(acronym);
  }

  for (const c of candidates) {
    if (c.length === 3 && !taken.has(c)) return c;
  }

  // Fallback: append digit until unique
  for (let n = 2; n <= 9; n++) {
    const c = asciiBase.slice(0, 2) + n;
    if (!taken.has(c)) return c;
  }

  // Last resort: allow collision with warning
  const fallback = asciiBase.slice(0, 3);
  console.warn(`⚠️  Could not find a unique 3-letter prefix for "${key}", using "${fallback}" (collision with existing city)`);
  return fallback;
}

// ─── Nominatim ────────────────────────────────────────────────────────────────

async function nominatimFetch(params) {
  const url = new URL(NOMINATIM_BASE);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '5');
  url.searchParams.set('addressdetails', '1');
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined) url.searchParams.set(k, v);
  }

  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': NOMINATIM_UA,
      'Accept-Language': 'en',
    },
  });

  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  return res.json();
}

function selectBestResult(results) {
  if (!results.length) return null;

  // Tier 1: admin boundary at city level (place_rank 12–18) with a polygon
  const admin = results.filter(r =>
    r.class === 'boundary' &&
    r.type === 'administrative' &&
    r.geojson?.type?.includes('Polygon') &&
    Number(r.place_rank) >= 12 &&
    Number(r.place_rank) <= 18
  );

  if (admin.length > 0) {
    admin.sort((a, b) =>
      Math.abs(Number(a.place_rank) - 16) - Math.abs(Number(b.place_rank) - 16)
    );

    // Warn if top two share the same rank (ambiguous)
    if (admin.length > 1 && admin[0].place_rank === admin[1].place_rank) {
      console.log(`\n⚠️  Multiple city-level matches found for "${cityName}":`);
      admin.slice(0, 3).forEach((r, i) =>
        console.log(`     ${i + 1}. ${r.display_name} (rank ${r.place_rank})`)
      );
      console.log(`\n   Use --country <cc> to narrow down. Proceeding with first match.\n`);
    }

    return admin[0];
  }

  // Tier 2: any result with a polygon
  const withPolygon = results.filter(r => r.geojson?.type?.includes('Polygon'));
  if (withPolygon.length > 0) return withPolygon[0];

  // Tier 3: any result with a boundingbox
  return results[0] ?? null;
}

async function geocodeCity(name, country) {
  const params = { q: name, polygon_geojson: '1' };
  if (country) params.countrycodes = country;

  const results = await nominatimFetch(params);
  return selectBestResult(results);
}

async function suggestCities(name) {
  // Photon (Komoot/OSM) supports fuzzy matching — Nominatim does not
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(name)}&layer=city&limit=5`;
  const res = await fetch(url, { headers: { 'User-Agent': NOMINATIM_UA } });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.features ?? [])
    .filter(f => ['city', 'town', 'municipality'].includes(f.properties?.osm_value))
    .map(f => {
      const p = f.properties;
      const parts = [p.name, p.state, p.country].filter(Boolean);
      return parts.join(', ');
    });
}

// ─── BBox ─────────────────────────────────────────────────────────────────────

function bboxFromGeoJSON(geojson) {
  let coords = [];

  if (geojson.type === 'Polygon') {
    coords = geojson.coordinates[0];
  } else if (geojson.type === 'MultiPolygon') {
    for (const polygon of geojson.coordinates) {
      coords.push(...polygon[0]);
    }
  }

  if (!coords.length) return null;

  let minLat = Infinity, maxLat = -Infinity;
  let minLng = Infinity, maxLng = -Infinity;

  for (const [lng, lat] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  const fmt = n => n.toFixed(4);
  // scrape-city.mjs expects "south,west,north,east"
  return `${fmt(minLat)},${fmt(minLng)},${fmt(maxLat)},${fmt(maxLng)}`;
}

function bboxFromBoundingbox(bb) {
  // Nominatim boundingbox = [min_lat, max_lat, min_lng, max_lng]
  const [south, north, west, east] = bb.map(Number);
  return `${south.toFixed(4)},${west.toFixed(4)},${north.toFixed(4)},${east.toFixed(4)}`;
}

// ─── Subprocess ───────────────────────────────────────────────────────────────

function runScript(scriptName, args) {
  console.log(`\n$ node scripts/${scriptName} ${args.map(a => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`);
  console.log('');

  const result = spawnSync('node', [join(__dirname, scriptName), ...args], {
    stdio: 'inherit',
    cwd: join(__dirname, '..'),
  });

  if (result.status !== 0) {
    console.error(`\n❌ ${scriptName} exited with code ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const label = cityName.trim();
  const key = deriveKey(label);

  if (!key) {
    console.error(`❌ Could not derive a valid key from "${cityName}".`);
    process.exit(1);
  }

  // Load existing cities for prefix dedup and conflict check
  const existingCities = loadExistingCities();
  const existingPrefixes = existingCities.map(c => c.prefix).filter(Boolean);
  const prefix = derivePrefix(key, existingPrefixes);

  // Conflict check
  const outputPath = join(CITIES_DIR, `${key}.json`);
  if (existsSync(outputPath) && !flags.force && !flags.dryRun) {
    const existing = JSON.parse(readFileSync(outputPath, 'utf8'));
    console.error(`\n❌ City file already exists: scripts/cities/${key}.json`);
    console.error(`   Existing: ${existing.label} (${existing.barCount} bars, scraped ${existing.scrapedAt})`);
    console.error(`   Use --force to overwrite.\n`);
    process.exit(1);
  }

  // Nominatim lookup
  console.log(`\nLooking up "${label}" on Nominatim...`);
  let result;
  try {
    result = await geocodeCity(label, flags.country);
  } catch (err) {
    console.error(`\n❌ Nominatim request failed: ${err.message}`);
    process.exit(1);
  }

  if (!result) {
    // "Did you mean?" fallback
    let suggestions;
    try {
      suggestions = await suggestCities(label);
    } catch {
      suggestions = [];
    }

    console.error(`\n❌ City "${label}" not found.`);

    if (suggestions.length > 0) {
      console.error('');
      console.error('   Did you mean?');
      suggestions.slice(0, 3).forEach(s => console.error(`     • ${s}`));
      console.error('');
      console.error('   Re-run with the corrected name, or add --country <cc> to narrow results.');
    } else {
      console.error('   Check spelling or try --country <cc>.');
    }

    console.error('');
    process.exit(1);
  }

  // Extract bbox
  let bbox;
  let polygonNote = 'none (using bounding box)';

  if (result.geojson?.type?.includes('Polygon')) {
    bbox = bboxFromGeoJSON(result.geojson);
    const vertexCount = result.geojson.type === 'MultiPolygon'
      ? result.geojson.coordinates.reduce((sum, poly) => sum + poly[0].length, 0)
      : result.geojson.coordinates[0].length;
    polygonNote = `${result.geojson.type} (${vertexCount.toLocaleString()} vertices)`;
  }

  if (!bbox) {
    if (result.geojson) {
      console.warn('⚠️  GeoJSON present but not a Polygon type — falling back to bounding box.');
    } else {
      console.warn('⚠️  No polygon data found — using bounding box approximation.');
    }
    bbox = bboxFromBoundingbox(result.boundingbox);
  }

  const placeRankLabel = Number(result.place_rank) <= 12 ? 'county/region level'
    : Number(result.place_rank) <= 16 ? 'city level'
    : 'suburb/district level';

  console.log('');
  console.log(`Matched city:  ${result.display_name}`);
  console.log(`Place rank:    ${result.place_rank} (${placeRankLabel})`);
  console.log(`Polygon type:  ${polygonNote}`);
  console.log(`Bbox:          ${bbox}`);
  console.log('');
  console.log(`Derived key:   ${key}`);
  console.log(`Derived prefix: ${prefix}`);
  console.log(`Output file:   scripts/cities/${key}.json`);

  if (flags.dryRun) {
    console.log('\n══════════════════════════════════════════════════════');
    console.log('DRY RUN — no files will be written\n');
    console.log('Resolved parameters:');
    console.log(`  Key:           ${key}`);
    console.log(`  Prefix:        ${prefix}`);
    console.log(`  Label:         ${label}`);
    console.log(`  Default drink: ${defaultDrink}`);
    console.log(`  Bbox:          ${bbox}`);
    console.log('');
    console.log('Would run:');
    console.log(`  node scripts/scrape-city.mjs ${key} ${prefix} "${label}" "${bbox}" "${defaultDrink}"`);
    if (!flags.noBuild) console.log('  node scripts/build-database.mjs');
    console.log('');
    return;
  }

  console.log('\n══════════════════════════════════════════════════════');

  runScript('scrape-city.mjs', [key, prefix, label, bbox, defaultDrink]);

  if (!flags.noBuild) {
    console.log('\n══════════════════════════════════════════════════════');
    console.log('Building database...');
    runScript('build-database.mjs', []);
  }
}

main().catch(err => {
  console.error(`\nFatal: ${err.message}`);
  process.exit(1);
});
