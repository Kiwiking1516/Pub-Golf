import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Geolocation } from '@capacitor/geolocation';
import 'leaflet/dist/leaflet.css';
import { useGame } from '@/context/GameContext';
import { getBarsForCity } from '@/data/pubs';
import { useLanguage } from '@/context/LanguageContext';
import { useEntitlements } from '@/hooks/useEntitlements';
import MapAreaSelect from './MapAreaSelect';
import MapCourseBuilder from './MapCourseBuilder';
import MapSprintSelect from './MapSprintSelect';
import MapChoiceDialog from './MapChoiceDialog';
import LockedMapTools from './LockedMapTools';
import Paywall, { PremiumFeature } from './Paywall';
import { neutralizeDrinkLabel } from '@/utils/alcoholFree';
import { fetchWalkingRoute } from '@/utils/osrmRouting';
import { escapeHtml } from '@/lib/utils';
import { Map as MapIcon } from 'lucide-react';

const TYPE_ICONS: Record<string, string> = {
  brauhaus: '🏠',
  kneipe: '🍺',
  bar: '🍹',
  biergarten: '🌳',
  cocktailbar: '🍸',
  irish: '☘️',
  sportbar: '⚽',
  szene: '✨',
  craft: '🍺',
};

const CITY_COLORS: Record<string, string> = {
  münchen: '#d4af37',
  berlin: '#7744aa',
  frankfurt: '#88cc44',
  hamburg: '#1a7aaa',
  köln: '#cc2200',
};

function makeIcon(color: string, size: number = 13, label?: string) {
  if (label) {
    return L.divIcon({
      className: '',
      html: `<div style="
        width:${size + 10}px;height:${size + 10}px;
        background:${color};
        border:3px solid rgba(255,255,255,0.95);
        border-radius:50%;
        box-shadow:0 2px 8px rgba(0,0,0,0.4);
        display:flex;align-items:center;justify-content:center;
        font-size:${size - 4}px;font-weight:800;color:#fff;
        font-family:sans-serif;
      ">${label}</div>`,
      iconSize: [size + 10, size + 10],
      iconAnchor: [(size + 10) / 2, (size + 10) / 2],
    });
  }
  return L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;background:${color};border:2.5px solid rgba(255,255,255,0.9);border-radius:50%;box-shadow:0 1px 5px rgba(0,0,0,0.4);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export default function MapTab() {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [mapReady, setMapReady] = useState<L.Map | null>(null);
  const gpsMarkerRef = useRef<L.Marker | null>(null);
  const routeLinesRef = useRef<L.Polyline[]>([]);
  const markersRef = useRef<L.Marker[]>([]);
  const [navTarget, setNavTarget] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [activeMode, setActiveMode] = useState<'none' | 'area' | 'builder' | 'sprint'>('none');
  const { holes, city, currentHole, alcoholFreeMode } = useGame();
  const { t, lang } = useLanguage();
  const { isPremium } = useEntitlements();
  const [paywallFeature, setPaywallFeature] = useState<PremiumFeature | null>(null);

  const cityColor = city ? CITY_COLORS[city] || '#d4af37' : '#d4af37';

  const holeCoords = useMemo(() => holes.map(hole => {
    if (hole.lat != null && hole.lng != null) {
      const bars = city ? getBarsForCity(city) : [];
      const bar = hole.barId
        ? bars.find(b => b.id === hole.barId)
        : bars.find(b => b.name.toLowerCase() === hole.name.toLowerCase());
      return { lat: hole.lat, lng: hole.lng, bar: bar || null };
    }

    if (!city) return null;
    const bars = getBarsForCity(city);

    let match = bars.find(b => b.name.toLowerCase() === hole.name.toLowerCase());
    if (match) return { lat: match.lat, lng: match.lng, bar: match };

    match = bars.find(b =>
      hole.name.toLowerCase().includes(b.name.toLowerCase()) ||
      b.name.toLowerCase().includes(hole.name.toLowerCase())
    );
    if (match) return { lat: match.lat, lng: match.lng, bar: match };

    const holeWords = hole.name.toLowerCase().replace(/[^a-zäöüß\s]/g, '').split(/\s+/).filter(w => w.length > 2);
    let bestMatch: typeof bars[0] | null = null;
    let bestScore = 0;
    for (const b of bars) {
      const barWords = b.name.toLowerCase().replace(/[^a-zäöüß\s]/g, '').split(/\s+/).filter(w => w.length > 2);
      const overlap = holeWords.filter(w => barWords.some(bw => bw.includes(w) || w.includes(bw))).length;
      if (overlap > bestScore && overlap >= 2) {
        bestScore = overlap;
        bestMatch = b;
      }
    }
    if (bestMatch) return { lat: bestMatch.lat, lng: bestMatch.lng, bar: bestMatch };

    return null;
  }), [holes, city]);

  const hasCoords = holeCoords.some(c => c !== null);

  useEffect(() => {
    if (!mapRef.current || !hasCoords) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const validCoords = holeCoords.filter(c => c !== null) as NonNullable<typeof holeCoords[0]>[];
    if (validCoords.length === 0) return;

    const centerLat = validCoords.reduce((s, c) => s + c.lat, 0) / validCoords.length;
    const centerLng = validCoords.reduce((s, c) => s + c.lng, 0) / validCoords.length;

    const map = L.map(mapRef.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView([centerLat, centerLng], 13);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const routePoints: L.LatLngExpression[] = [];
    // Compacted (skips holes without coords) — aligns with `validCoords`/`routes`.
    const markerRefs: L.Marker[] = [];
    let disposed = false;
    let gpsWatch: Promise<string> | null = null;
    // Sparse, keyed by hole index — that is what `currentHole` indexes.
    markersRef.current = [];

    holeCoords.forEach((coord, i) => {
      if (!coord) return;

      routePoints.push([coord.lat, coord.lng]);
      // Neutral icon here; the current/past highlight is applied by a separate
      // effect so advancing a hole does not tear down and rebuild the map.
      const icon = makeIcon(`${cityColor}99`, 13, String(i + 1));

      const hole = holes[i];
      const typeIcon = coord.bar ? TYPE_ICONS[coord.bar.type] || '🍺' : '🍺';

      // Every interpolation below is escaped: hole.name/drink/time come from
      // shared `?course=` links and are attacker-controllable.
      const popup = `
        <div style="font-family:sans-serif;min-width:180px;">
          <div style="font-size:14px;font-weight:700;margin-bottom:4px;">${i + 1}. ${escapeHtml(hole.name)}</div>
          ${coord.bar ? `<div style="font-size:11px;color:#666;margin-bottom:6px;">📍 ${escapeHtml(coord.bar.address)}${coord.bar.district ? ` · ${escapeHtml(coord.bar.district)}` : ''}</div>` : ''}
          <div style="display:flex;gap:6px;margin-bottom:6px;">
            <span style="padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600;background:${cityColor}22;color:${cityColor}">${typeIcon} ${escapeHtml(coord.bar?.type || 'bar')}</span>
            <span style="padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600;background:#f0f0f0;color:#333">⛳ Par ${escapeHtml(hole.par)}</span>
          </div>
          <div style="font-size:12px;color:#444;">🍺 ${escapeHtml(neutralizeDrinkLabel(hole.drink, alcoholFreeMode, lang))}</div>
          <div style="font-size:11px;color:#888;margin-top:4px;">🕐 ${escapeHtml(hole.time)}</div>
          <button type="button" data-pg-nav
             style="display:inline-block;margin-top:8px;padding:4px 12px;border-radius:8px;font-size:12px;font-weight:600;background:${cityColor};color:white;text-decoration:none;border:none;cursor:pointer;">
             Route
          </button>
        </div>
      `;

      const marker = L.marker([coord.lat, coord.lng], { icon }).addTo(map);
      marker.bindPopup(popup, { maxWidth: 280 });
      // Wire the button via a listener rather than an inline onclick — the name
      // must never be interpolated into an HTML attribute.
      marker.on('popupopen', (e: L.PopupEvent) => {
        const btn = e.popup.getElement()?.querySelector('[data-pg-nav]');
        btn?.addEventListener(
          'click',
          () => setNavTarget({ lat: coord.lat, lng: coord.lng, label: hole.name }),
          { once: true },
        );
      });
      markerRefs.push(marker);
      markersRef.current[i] = marker;
    });

    if (routePoints.length > 1) {
      const fallbackShadow = L.polyline(routePoints, {
        color: '#000000',
        weight: 8,
        opacity: 0.4,
      }).addTo(map);
      const fallbackLine = L.polyline(routePoints, {
        color: cityColor,
        weight: 5,
        opacity: 0.9,
        dashArray: '12, 6',
      }).addTo(map);
      routeLinesRef.current = [fallbackShadow, fallbackLine];
    }

    if (validCoords.length >= 2) {
      const segmentPromises = validCoords
        .slice(0, -1)
        .map((from, i) => fetchWalkingRoute(from, validCoords[i + 1]));

      Promise.allSettled(segmentPromises).then((results) => {
        if (disposed) return;

        const routes = results.map((r) =>
          r.status === 'fulfilled' ? r.value : null,
        );
        // Degrade per segment, not all-or-nothing: on an 18-stop course a
        // single failed leg (timeout, 429, tunnel) used to discard all 17
        // walking routes and revert the whole map to straight lines.
        if (routes.every((r) => r === null)) return;

        routeLinesRef.current.forEach((l) => l.remove());
        routeLinesRef.current = [];

        routes.forEach((route, i) => {
          const from = validCoords[i];
          const to = validCoords[i + 1];
          if (!from || !to) return;
          const latLngs: L.LatLngExpression[] = route
            ? route.coordinates.map(([lng, lat]): L.LatLngExpression => [lat, lng])
            : [[from.lat, from.lng], [to.lat, to.lng]];
          const shadow = L.polyline(latLngs, {
            color: '#000000',
            weight: 8,
            opacity: 0.4,
          }).addTo(map);
          const line = L.polyline(latLngs, {
            color: cityColor,
            weight: 5,
            opacity: 0.85,
            // Only the legs that failed stay dashed, so the gap is visible.
            ...(route ? {} : { dashArray: '12, 6' }),
          }).addTo(map);
          routeLinesRef.current.push(shadow, line);
        });

        routes.forEach((route, i) => {
          if (!route || !markerRefs[i]) return;
          const walkMins = Math.ceil(route.distanceMeters / 75);
          const popup = markerRefs[i].getPopup();
          if (!popup) return;
          const current = popup.getContent();
          if (typeof current !== 'string') return;
          const idx = current.lastIndexOf('</div>');
          if (idx === -1) return;
          const updated =
            current.slice(0, idx) +
            `<div style="margin-top:6px;font-size:11px;opacity:0.7">🚶 ~${walkMins} min walk to next stop</div>` +
            current.slice(idx);
          popup.setContent(updated);
        });
      });
    }

    if (validCoords.length > 1) {
      const bounds = L.latLngBounds(validCoords.map(c => [c.lat, c.lng] as L.LatLngExpression));
      map.fitBounds(bounds, { padding: [40, 40] });
    }

    mapInstanceRef.current = map;
    setMapReady(map);

    // GPS live location — premium
    if (isPremium && 'geolocation' in navigator) {
      const gpsIcon = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:20px;height:20px;">
          <div style="position:absolute;inset:0;background:rgba(66,133,244,0.2);border-radius:50%;animation:gpsPulse 2s ease-out infinite;"></div>
          <div style="position:absolute;top:5px;left:5px;width:10px;height:10px;background:#4285F4;border:2.5px solid white;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>
        </div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      // Keep the promise, not the resolved id: if cleanup runs before the id
      // arrives, an id-based guard would skip clearWatch and leak a GPS
      // watcher for the rest of the session.
      gpsWatch = Geolocation.watchPosition(
        { enableHighAccuracy: true, maximumAge: 5000 },
        (pos, err) => {
          if (err || !pos) return;
          const latlng: L.LatLngExpression = [pos.coords.latitude, pos.coords.longitude];
          if (gpsMarkerRef.current) {
            gpsMarkerRef.current.setLatLng(latlng);
          } else {
            gpsMarkerRef.current = L.marker(latlng, { icon: gpsIcon, zIndexOffset: 1000 }).addTo(map);
          }
        }
      );
    }

    return () => {
      disposed = true;
      routeLinesRef.current.forEach((l) => l.remove());
      routeLinesRef.current = [];
      markersRef.current = [];
      gpsWatch?.then((id) => Geolocation.clearWatch({ id })).catch(() => { /* watch never started */ });
      if (gpsMarkerRef.current) {
        gpsMarkerRef.current.remove();
        gpsMarkerRef.current = null;
      }
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
    // `currentHole` deliberately excluded: it only affects marker icons, which
    // the effect below repaints in place. Including it rebuilt the whole map on
    // every hole, discarding the user's pan/zoom mid-game.
  }, [holeCoords, city, cityColor, hasCoords, alcoholFreeMode, lang, isPremium]);

  // Repaint current/past/upcoming markers without touching the map instance.
  useEffect(() => {
    markersRef.current.forEach((marker, i) => {
      const isCurrent = i === currentHole;
      const isPast = i < currentHole;
      marker.setIcon(
        makeIcon(
          isCurrent ? '#fff' : isPast ? cityColor : `${cityColor}99`,
          isCurrent ? 18 : 13,
          String(i + 1),
        ),
      );
    });
  }, [currentHole, cityColor, mapReady]);

  if (!hasCoords) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <MapIcon className="w-10 h-10 mb-4 text-muted-foreground" aria-hidden="true" />
        <p className="text-foreground font-display text-lg mb-2">{t('map.noData')}</p>
        <p className="text-muted-foreground text-sm">
          {t('map.noDataDesc')}
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <div ref={mapRef} className="h-full w-full" style={{ minHeight: '300px' }} />
      {/* Custom course builder controls — premium; free users see locked buttons */}
      {!isPremium && <LockedMapTools onLocked={setPaywallFeature} />}
      <Paywall open={paywallFeature !== null} onClose={() => setPaywallFeature(null)} highlight={paywallFeature ?? undefined} />
      {isPremium && (
        <>
          <MapAreaSelect
            map={mapReady}
            city={city}
            active={activeMode === 'area'}
            onToggle={() => setActiveMode(prev => prev === 'area' ? 'none' : 'area')}
          />
          <MapCourseBuilder
            map={mapReady}
            city={city}
            active={activeMode === 'builder'}
            onToggle={() => setActiveMode(prev => prev === 'builder' ? 'none' : 'builder')}
          />
          <MapSprintSelect
            map={mapReady}
            city={city}
            active={activeMode === 'sprint'}
            onToggle={() => setActiveMode(prev => prev === 'sprint' ? 'none' : 'sprint')}
          />
        </>
      )}
      {navTarget && (
        <MapChoiceDialog
          lat={navTarget.lat}
          lng={navTarget.lng}
          label={navTarget.label}
          onClose={() => setNavTarget(null)}
        />
      )}
    </div>
  );
}
