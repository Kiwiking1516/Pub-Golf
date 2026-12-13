import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import L from 'leaflet';
import { Geolocation } from '@capacitor/geolocation';
import { toast } from 'sonner';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import PubList from '@/components/PubList';
import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { getBarsForCity, distanceKm } from '@/data/pubs';
import { buildHolesFromPubs } from '@/utils/buildHoles';
import {
  corridorCandidates,
  corridorPolygon,
  nearestPubWithin,
  pickSprintCourse,
  SprintAnchor,
} from '@/utils/pubSprint';
import { CityId, PubLocation } from '@/types/game';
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

/** Tap tolerance for snapping to a pub, in screen pixels — thumb-sized at any zoom. */
const SNAP_PX = 18;

function makeAnchorIcon(color: string, label: string, pinned: boolean) {
  const size = 28;
  return L.divIcon({
    className: '',
    html: `<div style="
      width:${size}px;height:${size}px;
      background:${color};
      border:3px ${pinned ? 'solid' : 'dashed'} rgba(255,255,255,0.95);
      border-radius:50%;
      box-shadow:0 2px 8px rgba(0,0,0,0.4);
      display:flex;align-items:center;justify-content:center;
      font-size:13px;font-weight:800;color:#fff;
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

export default function MapSprintSelect({ map, city, active, onToggle }: Props) {
  const { setCustomHoles, setActiveTab, setMode, mode } = useGame();
  const { t } = useLanguage();
  const confirmDiscard = useConfirmDiscard();

  // Both ends live in one state object so the map-click handler can decide which
  // one it is setting from the *latest* value. With two separate useStates, two
  // quick taps both landed on the start: the second tap ran against a handler
  // still closed over `start === null`.
  const [ends, setEnds] = useState<{ start: SprintAnchor | null; finish: SprintAnchor | null }>({
    start: null,
    finish: null,
  });
  const { start, finish } = ends;
  const [corridor, setCorridor] = useState(400);
  const { begin, cancel } = useCancellable(active);
  const lastTapRef = useRef<{ time: number; point: L.Point } | null>(null);

  const setAnchor = useCallback((anchor: SprintAnchor) => {
    setEnds(prev => (prev.start ? { ...prev, finish: anchor } : { ...prev, start: anchor }));
  }, []);

  /** Which end the pub list is currently choosing for, or null when it is closed. */
  const [picking, setPicking] = useState<'start' | 'finish' | null>(null);

  const pickFromList = useCallback((pub: PubLocation) => {
    cancel();
    const anchor: SprintAnchor = { lat: pub.lat, lng: pub.lng, pinnedPubId: pub.id };
    setEnds(prev => (picking === 'finish' ? { ...prev, finish: anchor } : { ...prev, start: anchor }));
    setPicking(null);
  }, [picking, cancel]);
  const [showInstruction, setShowInstruction] = useState(false);

  const contextDotsRef = useRef<L.Marker[]>([]);
  const candidateDotsRef = useRef<L.Marker[]>([]);
  const anchorMarkersRef = useRef<L.Marker[]>([]);
  const corridorShapeRef = useRef<L.Polygon | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const instructionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cityColor = city ? CITY_COLORS[city] || '#d4af37' : '#d4af37';
  const allBars = useMemo(() => (city ? getBarsForCity(city) : []), [city]);

  const candidates = useMemo(
    () => (start && finish ? corridorCandidates(allBars, start, finish, corridor) : []),
    [allBars, start, finish, corridor],
  );
  const candidateIds = useMemo(() => new Set(candidates.map(c => c.pub.id)), [candidates]);

  const routeKm = start && finish ? distanceKm(start.lat, start.lng, finish.lat, finish.lng) : 0;
  /** Same pub (or same spot) at both ends — there is no direction to walk in. */
  const zeroLength = Boolean(start && finish && routeKm === 0);

  const countColor = candidates.length >= 9 ? 'text-primary' : 'text-destructive';

  const anchorLabel = useCallback(
    (anchor: SprintAnchor | null) => {
      if (!anchor) return null;
      if (!anchor.pinnedPubId) return t('sprint.droppedPin');
      return allBars.find(b => b.id === anchor.pinnedPubId)?.name ?? t('sprint.droppedPin');
    },
    [allBars, t],
  );

  const clearMapElements = useCallback(() => {
    contextDotsRef.current.forEach(m => m.remove());
    contextDotsRef.current = [];
    candidateDotsRef.current.forEach(m => m.remove());
    candidateDotsRef.current = [];
    anchorMarkersRef.current.forEach(m => m.remove());
    anchorMarkersRef.current = [];
    corridorShapeRef.current?.remove();
    corridorShapeRef.current = null;
    routeLineRef.current?.remove();
    routeLineRef.current = null;
  }, []);

  // Static grey context layer — every bar in the city. Drawn once per city so that
  // dragging the corridor slider only redraws the (much smaller) candidate layer.
  // ponytail: one marker per bar, so ~10k DOM nodes in London. Matches the existing
  // builders; switch to L.circleMarker with preferCanvas if it ever drags.
  useEffect(() => {
    if (!map || !active) return;

    allBars.forEach(bar => {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:5px;height:5px;background:#888;border-radius:50%;opacity:0.4;border:1px solid rgba(255,255,255,0.6);"></div>`,
        iconSize: [5, 5],
        iconAnchor: [2.5, 2.5],
      });
      contextDotsRef.current.push(L.marker([bar.lat, bar.lng], { icon, interactive: false }).addTo(map));
    });

    return () => {
      contextDotsRef.current.forEach(m => m.remove());
      contextDotsRef.current = [];
    };
  }, [map, active, allBars]);

  // Highlighted candidates + corridor shape + centre line
  useEffect(() => {
    if (!map || !active) return;

    candidateDotsRef.current.forEach(m => m.remove());
    candidateDotsRef.current = [];
    corridorShapeRef.current?.remove();
    corridorShapeRef.current = null;
    routeLineRef.current?.remove();
    routeLineRef.current = null;

    if (start && finish) {
      const corners = corridorPolygon(start, finish, corridor);
      if (corners.length) {
        corridorShapeRef.current = L.polygon(corners, {
          color: cityColor,
          fillColor: cityColor,
          fillOpacity: 0.1,
          weight: 2,
          dashArray: '8, 4',
        }).addTo(map);
      }
      routeLineRef.current = L.polyline(
        [
          [start.lat, start.lng],
          [finish.lat, finish.lng],
        ],
        { color: cityColor, weight: 3, opacity: 0.7 },
      ).addTo(map);
    }

    candidates.forEach(({ pub }) => {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:8px;height:8px;background:${cityColor};border-radius:50%;border:1px solid rgba(255,255,255,0.6);"></div>`,
        iconSize: [8, 8],
        iconAnchor: [4, 4],
      });
      candidateDotsRef.current.push(L.marker([pub.lat, pub.lng], { icon, interactive: false }).addTo(map));
    });
  }, [map, active, candidates, start, finish, corridor, cityColor]);

  // Start / finish badges
  useEffect(() => {
    if (!map || !active) return;

    anchorMarkersRef.current.forEach(m => m.remove());
    anchorMarkersRef.current = [];

    if (start) {
      anchorMarkersRef.current.push(
        L.marker([start.lat, start.lng], {
          icon: makeAnchorIcon(cityColor, 'S', Boolean(start.pinnedPubId)),
        // Leaflet passes a marker tap on to the map unless the marker listens.
        }).on('click', () => {}).addTo(map),
      );
    }
    if (finish) {
      anchorMarkersRef.current.push(
        L.marker([finish.lat, finish.lng], {
          icon: makeAnchorIcon(cityColor, 'F', Boolean(finish.pinnedPubId)),
        }).on('click', () => {}).addTo(map),
      );
    }
  }, [map, active, start, finish, cityColor]);

  // Map taps set the start, then the finish; snapping to a pub when one is close.
  useEffect(() => {
    if (!map || !active) return;

    const onClick = (e: L.LeafletMouseEvent) => {
      // A double-tap arrives as two clicks and would put the finish on the start.
      const last = lastTapRef.current;
      lastTapRef.current = { time: Date.now(), point: e.containerPoint };
      if (last && Date.now() - last.time < 400 && e.containerPoint.distanceTo(last.point) <= SNAP_PX) return;
      cancel();

      // Convert the pixel tolerance to metres at the current zoom, so snapping stays
      // thumb-sized instead of becoming unhittable when zoomed out.
      const centre = map.getCenter();
      const px = map.latLngToContainerPoint(centre);
      const toleranceMeters = map.distance(centre, map.containerPointToLatLng([px.x + SNAP_PX, px.y]));

      const snapped = nearestPubWithin(allBars, e.latlng.lat, e.latlng.lng, toleranceMeters);
      // Third tap onwards replaces the finish — the end of the night is what people tweak.
      setAnchor(
        snapped
          ? { lat: snapped.lat, lng: snapped.lng, pinnedPubId: snapped.id }
          : { lat: e.latlng.lat, lng: e.latlng.lng },
      );
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [map, active, allBars, setAnchor, cancel]);

  // Cleanup on deactivate
  useEffect(() => {
    if (!active) {
      clearMapElements();
      setEnds({ start: null, finish: null });
      setCorridor(400);
      setPicking(null);
    }
  }, [active, clearMapElements]);

  const toggleActive = () => {
    if (!active) {
      onToggle();
      setShowInstruction(true);
      if (instructionTimerRef.current) clearTimeout(instructionTimerRef.current);
      instructionTimerRef.current = setTimeout(() => setShowInstruction(false), 3000);
    } else {
      onToggle();
      setShowInstruction(false);
    }
  };

  const useMyLocation = async () => {
    const isCurrent = begin();
    try {
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true });
      if (!isCurrent()) return;
      setAnchor({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      if (!isCurrent()) return;
      toast(t('map.locationDenied'));
    }
  };

  const generateCourse = (count: 9 | 18) => {
    if (!start || !finish || candidates.length < count) return;
    if (!confirmDiscard()) return;

    const pubs = pickSprintCourse(candidates, count, start, finish);
    const holes = buildHolesFromPubs(pubs, city as CityId | null);

    if (!mode) setMode('biergolf');
    setCustomHoles(holes, 'builder');
    onToggle();
    clearMapElements();
    setActiveTab('spiel');
    toast(t('map.courseCreatedShare'));
  };

  const avgLegMeters = (count: number) =>
    routeKm > 0 && count > 1 ? Math.round((routeKm * 1000) / (count - 1)) : 0;

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={toggleActive}
        className="absolute top-44 right-2.5 z-10 w-10 h-10 rounded-lg flex items-center justify-center shadow-lg transition-colors"
        style={{
          background: active ? cityColor : 'hsl(var(--card))',
          color: active ? '#fff' : 'hsl(var(--foreground))',
        }}
        title={t('sprint.title')}
      >
        <Glyph name="arrow-right" className="w-5 h-5" />
      </button>

      {/* Instruction overlay */}
      {active && showInstruction && !finish && (
        <div className="absolute top-2 left-2 right-14 z-10 bg-card/95 backdrop-blur-sm rounded-lg p-3 flex items-center gap-2 animate-fade-in">
          <p className="text-foreground text-xs flex-1">
            {start ? t('sprint.tapFinish') : t('sprint.tapStart')}
          </p>
          <button
            onClick={useMyLocation}
            className="flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-md bg-primary/20 text-primary whitespace-nowrap"
          >
            <Glyph name="pin" className="w-3 h-3" />
            {t('map.useMyLocation')}
          </button>
        </div>
      )}

      {/* Control sheet — visible as soon as the mode is on, so the pub list is
          reachable without having to tap the map first. */}
      {active && (
        <div className="absolute bottom-0 left-0 right-0 z-10 bg-card/95 backdrop-blur-sm border-t border-border p-4 pb-6 animate-fade-in safe-bottom">
          <div className="flex items-start justify-between mb-3 gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              {(['start', 'finish'] as const).map(end => {
                const anchor = end === 'start' ? start : finish;
                return (
                  <button
                    key={end}
                    onClick={() => setPicking(end)}
                    className="w-full flex items-center gap-1.5 text-left tap-target"
                  >
                    <span className="text-foreground text-xs font-semibold shrink-0">
                      {t(end === 'start' ? 'sprint.start' : 'sprint.finish')}:
                    </span>
                    <span className={`text-xs truncate ${anchor ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {anchor ? anchorLabel(anchor) : t('sprint.notSet')}
                    </span>
                    <Glyph name="list" className="w-3.5 h-3.5 text-muted-foreground shrink-0 ml-auto" />
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => {
                onToggle();
                setShowInstruction(false);
              }}
              className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center bg-muted text-muted-foreground"
            >
              <Glyph name="close" className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 mb-3">
            <button
              onClick={() => { cancel(); setEnds({ start: null, finish: null }); }}
              className="text-xs px-2 py-1 rounded-md bg-muted text-muted-foreground"
            >
              {t('sprint.reset')}
            </button>
            {finish && (
              <button
                onClick={() => { cancel(); setEnds(prev => ({ ...prev, finish: null })); }}
                className="text-xs px-2 py-1 rounded-md bg-muted text-muted-foreground"
              >
                {t('sprint.clearFinish')}
              </button>
            )}
            <button
              onClick={useMyLocation}
              className="flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-muted text-muted-foreground"
            >
              <Glyph name="pin" className="w-3 h-3" />
              {t('map.useMyLocation')}
            </button>
          </div>

          {start && finish && (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="text-foreground text-sm font-semibold">
                  {t('sprint.corridor')}: {corridor} m
                </span>
                <span className={`text-sm font-bold ${countColor}`}>
                  {candidates.length} {t('map.barsFound')}
                </span>
              </div>

              <div className="mb-3 flex items-center gap-3">
                <span className="text-muted-foreground text-xs">100m</span>
                <Slider
                  value={[corridor]}
                  min={100}
                  max={1500}
                  step={50}
                  onValueChange={([v]) => setCorridor(v)}
                  className="flex-1"
                />
                <span className="text-muted-foreground text-xs">1.5km</span>
              </div>

              <p className="text-muted-foreground text-xs mb-2">
                {routeKm.toFixed(1)} km · {t('sprint.avgLeg')}: {avgLegMeters(9)} m (9) ·{' '}
                {avgLegMeters(18)} m (18)
              </p>

              <div className="flex gap-2 mt-3">
                <Button
                  onClick={() => generateCourse(9)}
                  disabled={candidates.length < 9}
                  className="flex-1"
                  variant="outline"
                >
                  {t('map.generate9')}
                </Button>
                <Button
                  onClick={() => generateCourse(18)}
                  disabled={candidates.length < 18}
                  className="flex-1"
                  variant="default"
                >
                  {t('map.generate18')}
                </Button>
              </div>

              {candidates.length < 9 && (
                <p className="text-destructive text-xs text-center mt-2">
                  {/* A zero-length route has no corridor to widen — telling the user
                      to drag the slider would be wrong advice. */}
                  {zeroLength ? t('sprint.samePub') : t('sprint.widenCorridor')}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* Pub picker — choose an end by name instead of hunting for it on the map */}
      {active && picking && (
        <div
          className="fixed inset-0 z-[1001] flex flex-col bg-background"
          style={{ height: 'var(--app-height, 100dvh)' }}
        >
          <div className="flex-shrink-0 px-4 pt-safe pt-3 text-sm font-semibold text-foreground">
            {t(picking === 'start' ? 'sprint.chooseStart' : 'sprint.chooseFinish')}
          </div>
          <PubList
            bars={allBars}
            cityColor={cityColor}
            onPick={pickFromList}
            headerActions={
              <button
                onClick={() => setPicking(null)}
                className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center bg-muted text-foreground"
              >
                <Glyph name="close" className="w-5 h-5" />
              </button>
            }
          />
        </div>
      )}
    </>
  );
}
