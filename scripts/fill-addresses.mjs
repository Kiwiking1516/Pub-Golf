/**
 * Fill in "Address unknown" / "Adresse unbekannt" rows in the bar database by
 * reverse-geocoding each bar's own coordinates via Nominatim.
 *
 * These bars came from OSM in the first place, so a missing address means the OSM
 * node simply has no addr:* tags — not that the place is unfindable. Reverse
 * geocoding returns the street address of the spot the app already routes to, which
 * is both authoritative and self-consistent with the map pin.
 *
 * Usage:
 *   node scripts/fill-addresses.mjs --city münchen            # one city
 *   node scripts/fill-addresses.mjs --city münchen --dry-run  # resolve, write nothing
 *   node scripts/fill-addresses.mjs --all                     # every city (slow)
 *   node scripts/fill-addresses.mjs --city krakow --lang pl   # local street names (default de,en)
 *
 * ponytail: 1.1 s between calls to respect Nominatim's 1 req/s policy, so a full
 * run over all 3,132 unknown rows takes ~an hour. Results are cached to
 * scripts/.address-cache.json so re-runs are free and interruptions are cheap.
 * If this ever needs to be faster, self-host Nominatim or use a keyed provider.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAW_PATH = join(__dirname, '..', 'src', 'data', 'bar-database-raw.js');
const CACHE_PATH = join(__dirname, '.address-cache.json');

const NOMINATIM_UA = 'PubGolf/1.0 (pub-golf-munich)';
const REVERSE_BASE = 'https://nominatim.openstreetmap.org/reverse';
const DELAY_MS = 1100;

const UNKNOWN = /^(address unknown|adresse unbekannt)$/i;
const isUnknown = a => UNKNOWN.test((a || '').trim());

const args = process.argv.slice(2);
const has = f => args.includes(f);
const val = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };

const city = val('--city');
const dryRun = has('--dry-run');
const all = has('--all');
const limit = Number(val('--limit') || 0);
// Nominatim translates street names to the requested language (Szewska -> "Schugasse" under de),
// so non-German cities must pass their own. Default stays de,en to keep the existing cache valid.
const lang = val('--lang') || 'de,en';

if (!city && !all) {
  console.error('Specify --city <name> or --all');
  process.exit(1);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

const cache = existsSync(CACHE_PATH) ? JSON.parse(readFileSync(CACHE_PATH, 'utf8')) : {};
const cacheKey = (lat, lng) => lang === 'de,en' ? `${lat},${lng}` : `${lat},${lng}|${lang}`;

/** German-style "Street 12a" from Nominatim's address parts, or null if unusable. */
function formatAddress(addr) {
  if (!addr) return null;
  const street = addr.road || addr.pedestrian || addr.footway || addr.square;
  if (!street) return null;
  return addr.house_number ? `${street} ${addr.house_number}` : street;
}

/**
 * A human-readable neighbourhood name.
 *
 * München's `suburb` is often the numeric Stadtbezirksteil ("8.2") rather than a
 * name, while `quarter` carries the real one ("Theresienhöhe"). Anything that is
 * only digits and dots is a code, not a place, so skip it.
 */
function pickDistrict(addr) {
  if (!addr) return null;
  const candidates = [addr.suburb, addr.quarter, addr.city_district, addr.borough, addr.neighbourhood];
  return candidates.find(d => d && !/^[\d.\s]+$/.test(d)) || null;
}

async function reverse(lat, lng) {
  const key = cacheKey(lat, lng);
  if (cache[key] !== undefined) return cache[key];

  const url = new URL(REVERSE_BASE);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', lat);
  url.searchParams.set('lon', lng);
  url.searchParams.set('zoom', '18');
  url.searchParams.set('addressdetails', '1');

  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': NOMINATIM_UA, 'Accept-Language': lang },
  });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const data = await res.json();

  const result = {
    address: formatAddress(data.address),
    district: pickDistrict(data.address),
  };
  cache[key] = result;
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 0));
  await sleep(DELAY_MS);
  return result;
}

// ─── Parse the raw DB just enough to find and rewrite the rows we care about ───

const { BAR_DATABASE } = await import(RAW_PATH);

let targets = BAR_DATABASE.filter(b => isUnknown(b.address));
if (city) targets = targets.filter(b => b.city === city);
if (limit) targets = targets.slice(0, limit);

console.log(`${targets.length} rows to resolve${city ? ` in ${city}` : ''}${dryRun ? ' (dry run)' : ''}`);

/**
 * Apply pending rows to the database file.
 *
 * Re-reads the file on every flush instead of holding one snapshot for the whole
 * run: this takes ~an hour over all cities, and anything else editing
 * bar-database-raw.js meanwhile would otherwise be silently overwritten at the end.
 * Flushing periodically also means an interrupted run keeps its progress.
 */
/**
 * Locate a row by id AND coordinates.
 *
 * Ids are not unique in this database — roughly 1,569 of them are shared by
 * genuinely different pubs (bri-006 covers four). Taking the first id match wrote
 * nothing for ~750 rows, because the first match was usually a different pub that
 * already had an address, so the replace silently found no "Address unknown".
 * Coordinates are compared numerically so source formatting can't break the match.
 */
function findRow(out, r) {
  const idToken = `{ id: ${JSON.stringify(r.id)},`;
  let from = 0;
  for (;;) {
    const start = out.indexOf(idToken, from);
    if (start === -1) return null;
    const end = out.indexOf('},', start);
    if (end === -1) return null;
    const row = out.slice(start, end);
    const m = row.match(/lat: (-?[\d.]+), lng: (-?[\d.]+)/);
    if (m && Number(m[1]) === r.lat && Number(m[2]) === r.lng) return { start, end, row };
    from = start + 1;
  }
}

function flush(pending) {
  if (!pending.length) return 0;
  let out = readFileSync(RAW_PATH, 'utf8');
  let written = 0;

  for (const r of pending) {
    const found = findRow(out, r);
    if (!found) { console.error(`  row not found: ${r.id} @${r.lat},${r.lng}`); continue; }
    const { start, end } = found;

    let row = found.row;
    const before = row;

    row = row.replace(/address: "(?:Address unknown|Adresse unbekannt)"/,
      `address: ${JSON.stringify(r.newAddress)}`);

    if (r.newDistrict && !/district:/.test(row)) {
      row = row.replace(/(address: "[^"]*",)/, `$1 district: ${JSON.stringify(r.newDistrict.toLowerCase())},`);
    }

    if (row !== before) { out = out.slice(0, start) + row + out.slice(end); written++; }
  }

  writeFileSync(RAW_PATH, out);
  return written;
}

const FLUSH_EVERY = 100;
let pending = [];
let resolvedCount = 0;
let writtenTotal = 0;
let failed = 0;

for (let i = 0; i < targets.length; i++) {
  const bar = targets[i];
  try {
    const { address, district } = await reverse(bar.lat, bar.lng);
    if (address) {
      pending.push({ ...bar, newAddress: address, newDistrict: district });
      resolvedCount++;
    } else {
      failed++;
    }
  } catch (err) {
    console.error(`  ${bar.id} ${bar.name}: ${err.message}`);
    failed++;
  }

  if (!dryRun && pending.length >= FLUSH_EVERY) {
    writtenTotal += flush(pending);
    pending = [];
  }

  if ((i + 1) % 100 === 0 || i === targets.length - 1) {
    console.log(`  ${i + 1}/${targets.length} — resolved ${resolvedCount}, written ${writtenTotal}, no street ${failed}`);
  }
}

if (dryRun) {
  console.log(`\nresolved ${resolvedCount} / ${targets.length} (${failed} without a usable street)`);
  pending.slice(0, 15).forEach(r =>
    console.log(`  ${r.id} ${r.name} -> "${r.newAddress}"${r.newDistrict ? ` [${r.newDistrict}]` : ''}`));
  process.exit(0);
}

writtenTotal += flush(pending);
console.log(`\nresolved ${resolvedCount} / ${targets.length} (${failed} without a usable street)`);
console.log(`wrote ${writtenTotal} rows into ${RAW_PATH}`);
