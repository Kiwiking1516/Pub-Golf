import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import L from 'leaflet';
import { Button } from '@/components/ui/button';
import PubList from '@/components/PubList';
import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { getBarsForCity, optimizeRoute, distanceKm } from '@/data/pubs';
import { buildHolesFromPubs } from '@/utils/buildHoles';
import { CityId, PubLocation } from '@/types/game';
import { toast } from 'sonner';
import Glyph from '@/components/Glyph';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useCancellable } from '@/hooks/use-cancellable';

const CITY_COLORS: Record<string, string> = {
  münchen: '#d4af37',
  berlin: '#7744aa',
  frankfurt: '#88cc44',
  hamburg: '#1a7aaa',
  köln: '#cc2200',
};

function makeNumberedIcon(color: string, label: string) {
  const size = 23;
  return L.divIcon({
    className: '',
    html: `<div style="
      width:${size}px;height:${size}px;
      background:${color};
      border:3px solid rgba(255,255,255,0.95);
      border-radius:50%;
      box-shadow:0 2px 8px rgba(0,0,0,0.4);
      display:flex;align-items:center;justify-content:center;
      font-size:11px;font-weight:800;color:#fff;
      font-family:sans-serif;
    ">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

interface Props {
  map: L.Map | null;
  city: string | null;
  active: boolean;
  onToggle: () => void;
}

export default function MapCourseBuilder({ map, city, active, onToggle }: Props) {
  const { setCustomHoles, setActiveTab, setMode, mode } = useGame();
  const { t } = useLanguage();
  const confirmDiscard = useConfirmDiscard();

  const [selectedBars, setSelectedBars] = useState<PubLocation[]>([]);
  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState(false);

  const selectedMarkersRef = useRef<L.Marker[]>([]);
  const barDotsRef = useRef<L.Marker[]>([]);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const routeShadowRef = useRef<L.Polyline | null>(null);

  const cityColor = city ? CITY_COLORS[city] || '#d4af37' : '#d4af37';
  const allBars = useMemo(() => (city ? getBarsForCity(city) : []), [city]);

  const { begin, cancel } = useCancellable(active);
  /** A manual edit or closing the tool beats a location answer still on its way. */
  const cancelLocating = useCallback(() => { cancel(); setLocating(false); }, [cancel]);

  const getGpsPosition = useCallback((): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 });
    });
  }, []);

  const findNearestBar = useCallback((lat: number, lng: number, bars: PubLocation[]) => {
    let nearest: PubLocation | null = null;
    let nearestDist = Infinity;
    for (const bar of bars) {
      const d = distanceKm(lat, lng, bar.lat, bar.lng);
      if (d < nearestDist) { nearestDist = d; nearest = bar; }
    }
    return { bar: nearest, distKm: nearestDist };
  }, []);

  const handleStartFromLocation = useCallback(async () => {
    if (!('geolocation' in navigator)) { toast(t('map.locationDenied')); return; }
    setLocating(true);
    const isCurrent = begin();
    try {
      const pos = await getGpsPosition();
      if (!isCurrent()) return;
      const { bar, distKm: dist } = findNearestBar(pos.coords.latitude, pos.coords.longitude, allBars);
      if (!bar || dist > 5) { toast(t('map.noNearbyBars')); setLocating(false); return; }
      setSelectedBars([bar]);
      const meters = Math.round(dist * 1000);
      toast(`${t('map.nearestBarFound')}: ${bar.name} (${meters}m)`);
      if (map) map.panTo([bar.lat, bar.lng], { animate: true, duration: 0.3 });
    } catch {
      if (!isCurrent()) return;
      toast(t('map.locationDenied'));
    }
    setLocating(false);
  }, [allBars, map, t, getGpsPosition, findNearestBar, begin]);

  const handleSortFromHere = useCallback(async () => {
    if (!('geolocation' in navigator) || selectedBars.length < 2) return;
    setLocating(true);
    const isCurrent = begin();
    try {
      const pos = await getGpsPosition();
      if (!isCurrent()) return;
      const { bar: closest } = findNearestBar(pos.coords.latitude, pos.coords.longitude, selectedBars);
      if (!closest) { setLocating(false); return; }
      const rest = selectedBars.filter(b => b.id !== closest.id);
      setSelectedBars([closest, ...optimizeRoute(rest)]);
    } catch {
      if (!isCurrent()) return;
      toast(t('map.locationDenied'));
    }
    setLocating(false);
  }, [selectedBars, t, getGpsPosition, findNearestBar, begin]);

  const selectedIds = useMemo(() => new Set(selectedBars.map(b => b.id)), [selectedBars]);

  const clearMapElements = useCallback(() => {
    selectedMarkersRef.current.forEach(m => m.remove());
    selectedMarkersRef.current = [];
    barDotsRef.current.forEach(m => m.remove());
    barDotsRef.current = [];
    routeLineRef.current?.remove();
    routeLineRef.current = null;
    routeShadowRef.current?.remove();
    routeShadowRef.current = null;
  }, []);

  // Draw unselected bar dots on map
  useEffect(() => {
    if (!map || !active) return;

    barDotsRef.current.forEach(m => m.remove());
    barDotsRef.current = [];

    allBars.forEach(bar => {
      if (selectedIds.has(bar.id)) return;

      const icon = L.divIcon({
        className: '',
        html: `<div style="width:8px;height:8px;background:${cityColor};border-radius:50%;opacity:0.5;border:1px solid rgba(255,255,255,0.6);"></div>`,
        iconSize: [8, 8],
        iconAnchor: [4, 4],
      });

      const m = L.marker([bar.lat, bar.lng], { icon, interactive: false }).addTo(map);
      barDotsRef.current.push(m);
    });

    return () => {
      barDotsRef.current.forEach(m => m.remove());
      barDotsRef.current = [];
    };
  }, [map, active, allBars, cityColor, selectedIds]);

  // Draw selected markers + route line
  useEffect(() => {
    if (!map || !active) return;

    selectedMarkersRef.current.forEach(m => m.remove());
    selectedMarkersRef.current = [];
    routeLineRef.current?.remove();
    routeLineRef.current = null;
    routeShadowRef.current?.remove();
    routeShadowRef.current = null;

    selectedBars.forEach((bar, i) => {
      const icon = makeNumberedIcon(cityColor, String(i + 1));
      const m = L.marker([bar.lat, bar.lng], { icon }).addTo(map);
      selectedMarkersRef.current.push(m);
    });

    if (selectedBars.length > 1) {
      const points: L.LatLngExpression[] = selectedBars.map(b => [b.lat, b.lng]);
      routeShadowRef.current = L.polyline(points, {
        color: '#000000', weight: 8, opacity: 0.4,
      }).addTo(map);
      routeLineRef.current = L.polyline(points, {
        color: cityColor, weight: 5, opacity: 0.9, dashArray: '12, 6',
      }).addTo(map);
    }
  }, [map, active, selectedBars, cityColor]);

  // Cleanup on deactivate
  useEffect(() => {
    if (!active) {
      clearMapElements();
      setSelectedBars([]);
      setShowMap(false);
      setLocating(false);
    }
  }, [active, clearMapElements]);

  const addBar = useCallback((bar: PubLocation) => {
    cancelLocating();
    setSelectedBars(prev => {
      if (prev.length >= 18) {
        toast(t('map.maxReached'));
        return prev;
      }
      if (prev.some(b => b.id === bar.id)) return prev;
      return [...prev, bar];
    });
    if (map) {
      map.panTo([bar.lat, bar.lng], { animate: true, duration: 0.3 });
    }
  }, [map, t, cancelLocating]);

  const removeBar = useCallback((id: string) => {
    cancelLocating();
    setSelectedBars(prev => prev.filter(b => b.id !== id));
  }, [cancelLocating]);

  const toggleBar = useCallback((bar: PubLocation) => {
    if (selectedIds.has(bar.id)) {
      removeBar(bar.id);
    } else {
      addBar(bar);
    }
  }, [selectedIds, addBar, removeBar]);

  const handleOptimize = () => {
    cancelLocating();
    const optimized = optimizeRoute(selectedBars);
    setSelectedBars(optimized);
  };

  const generateCourse = () => {
    if (selectedBars.length < 2) return;
    if (!confirmDiscard()) return;

    const holes = buildHolesFromPubs(selectedBars, city as CityId | null);

    if (!mode) setMode('biergolf');
    setCustomHoles(holes, 'builder');
    onToggle();
    clearMapElements();
    setActiveTab('spiel');
    toast(t('map.courseCreatedShare'));
  };

  const getSelectionIndex = (id: string) => {
    const idx = selectedBars.findIndex(b => b.id === id);
    return idx >= 0 ? idx + 1 : null;
  };

  // Calculate header height: search (~56px) + chips strip (~40px if visible)
  const headerHeight = selectedBars.length > 0 ? 'calc(56px + 44px)' : '56px';
  const footerHeight = '64px';

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={onToggle}
        className="absolute top-32 right-2.5 z-10 w-10 h-10 rounded-lg flex items-center justify-center shadow-lg transition-colors"
        style={{
          background: active ? cityColor : 'hsl(var(--card))',
          color: active ? '#fff' : 'hsl(var(--foreground))',
        }}
        title={t('map.buildCourse')}
      >
        <Glyph name="route" className="w-5 h-5" />
      </button>

      {/* Full-screen overlay when active and showing list */}
      {active && !showMap && (
        <div className="fixed inset-0 z-[1001] flex flex-col bg-background" style={{ height: 'var(--app-height, 100dvh)' }}>
          {/* Search header + chip strip + scrollable list.
              The chip strip goes through `belowHeader`, not before <PubList>: the
              search header has to stay the first child of this column because it
              carries `pt-safe`. Rendering the chips above it put them under the
              status bar on a real device (the simulator hid it — it was running an
              older build). */}
          <PubList
            bars={allBars}
            cityColor={cityColor}
            belowHeader={
              selectedBars.length > 0 ? (
                <div className="flex-shrink-0 px-4 py-2 bg-background border-b border-border">
                  <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
                    {selectedBars.map((bar, i) => (
                      <button
                        key={bar.id}
                        onClick={() => removeBar(bar.id)}
                        className="flex-shrink-0 flex items-center gap-1 px-2 py-1 rounded-full bg-accent text-accent-foreground text-xs font-medium"
                      >
                        <span className="font-bold" style={{ color: cityColor }}>{i + 1}</span>
                        <span className="truncate max-w-[80px]">{bar.name}</span>
                        <Glyph name="close" className="w-3 h-3 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null
            }
            selectedIds={selectedIds}
            selectionIndex={getSelectionIndex}
            onPick={toggleBar}
            above={
              /* Start from location button - only when no bars selected */
              selectedBars.length === 0 ? (
                <button
                  onClick={handleStartFromLocation}
                  disabled={locating}
                  className="w-full flex items-center gap-3 py-3 px-3 rounded-xl mb-3 border-2 border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors tap-target text-left"
                >
                  <Glyph name="locate" className="w-5 h-5 text-primary " />
                  <span className="text-sm font-semibold text-foreground">
                    {locating ? t('map.findingLocation') : t('map.startFromLocation')}
                  </span>
                </button>
              ) : null
            }
            headerActions={
              <>
                <button
                  onClick={() => setShowMap(true)}
                  className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center bg-muted text-foreground"
                  title={t('map.showMap')}
                >
                  <Glyph name="map" className="w-5 h-5" />
                </button>
                <button
                  onClick={onToggle}
                  className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center bg-muted text-foreground"
                >
                  <Glyph name="close" className="w-5 h-5" />
                </button>
              </>
            }
          />

          {/* Footer buttons */}
          <div className="flex-shrink-0 px-4 py-3 border-t border-border bg-card/95 backdrop-blur-sm safe-bottom">
            {/* flex-wrap is load-bearing: at >=2 bars a third button appears and
                previously pushed "Create course" ~106px off a 375pt screen with
                overflow-x:visible — unreachable on every iPhone width. */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground font-medium whitespace-nowrap">
                {selectedBars.length} / 18
              </span>
              {selectedBars.length >= 2 && (
                <Button
                  onClick={handleSortFromHere}
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={locating}
                >
                  <Glyph name="locate" className="w-3.5 h-3.5" />
                  {t('map.sortFromHere')}
                </Button>
              )}
              <Button
                onClick={handleOptimize}
                variant="outline"
                size="sm"
                className="gap-1"
                disabled={selectedBars.length < 2}
              >
                <Glyph name="shuffle" className="w-3.5 h-3.5" />
                {t('map.optimizeRoute')}
              </Button>
              <Button
                onClick={generateCourse}
                disabled={selectedBars.length < 2}
                size="sm"
                /* w-full, not flex-1: forces the primary action onto its own
                   row so it can never be squeezed out by its siblings. */
                className="w-full"
                variant="default"
              >
                {t('map.createCourse')}
              </Button>
            </div>
            {selectedBars.length > 0 && selectedBars.length < 2 && (
              <p className="text-destructive text-xs text-center mt-1.5">{t('map.minRequired')}</p>
            )}
          </div>
        </div>
      )}

      {/* "Back to list" button when showing map */}
      {active && showMap && (
        <button
          onClick={() => setShowMap(false)}
          className="absolute top-2 left-14 z-10 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-card/95 backdrop-blur-sm shadow-lg border border-border text-sm font-medium text-foreground"
        >
          <Glyph name="list" className="w-4 h-4" />
          {t('map.showList')}
        </button>
      )}
    </>
  );
}
