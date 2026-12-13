import { ReactNode, useMemo, useState } from 'react';
import { Search, X, Plus, House, Beer, GlassWater, Trees, Martini, Clover, Volleyball, Sparkles, type LucideIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/context/LanguageContext';
import { PubLocation } from '@/types/game';

/**
 * Searchable, district-grouped pub list.
 *
 * Lifted out of MapCourseBuilder so PubSprint can pick its start and finish by
 * name instead of by hunting for a 18px snap target on a map with 9,327 pins.
 * Only the search header and the scrollable rows live here — each caller keeps
 * its own overlay chrome and footer, which differ and carry their own
 * hard-won layout fixes.
 *
 * Renders as a fragment: a fixed-height header followed by a flex-1 scroll
 * area. The caller supplies the flex column that contains them.
 */

const TYPE_ICONS: Record<string, LucideIcon> = {
  brauhaus: House,
  kneipe: Beer,
  bar: GlassWater,
  biergarten: Trees,
  cocktailbar: Martini,
  irish: Clover,
  sportbar: Volleyball,
  szene: Sparkles,
  craft: Beer,
};

interface Props {
  bars: PubLocation[];
  cityColor: string;
  onPick: (bar: PubLocation) => void;
  /** Ids to render as already-chosen. Omit for single-pick callers. */
  selectedIds?: Set<string>;
  /** Badge number for a chosen bar (its position in the course). */
  selectionIndex?: (id: string) => number | null;
  /** Buttons placed to the right of the search field (map toggle, close, …). */
  headerActions?: ReactNode;
  /**
   * Fixed strip between the search header and the scroll area — it stays put while
   * the list scrolls. The search header must remain the first child of the caller's
   * column because it carries `pt-safe`; anything rendered before it slides under
   * the status bar and Dynamic Island.
   */
  belowHeader?: ReactNode;
  /** Rendered at the top of the scroll area, above the first district — scrolls away. */
  above?: ReactNode;
}

export default function PubList({
  bars,
  cityColor,
  onPick,
  selectedIds,
  selectionIndex,
  headerActions,
  belowHeader,
  above,
}: Props) {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBars = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return bars;
    return bars.filter(b =>
      b.name.toLowerCase().includes(query) ||
      (b.district?.toLowerCase().includes(query)) ||
      b.address.toLowerCase().includes(query)
    );
  }, [bars, searchQuery]);

  const sortedBars = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (query) {
      return [...filteredBars].sort((a, b) => {
        const aName = a.name.toLowerCase().indexOf(query) >= 0 ? 0 : 1;
        const bName = b.name.toLowerCase().indexOf(query) >= 0 ? 0 : 1;
        if (aName !== bName) return aName - bName;
        return a.name.localeCompare(b.name);
      });
    }
    return [...filteredBars].sort((a, b) => {
      const distA = a.district || 'zzz';
      const distB = b.district || 'zzz';
      if (distA !== distB) return distA.localeCompare(distB);
      return a.name.localeCompare(b.name);
    });
  }, [filteredBars, searchQuery]);

  const districtGroups = useMemo(() => {
    if (searchQuery.trim()) return null;
    const groups: { district: string; bars: PubLocation[] }[] = [];
    let currentDistrict = '';
    for (const bar of sortedBars) {
      const d = bar.district || 'Sonstige';
      if (d !== currentDistrict) {
        currentDistrict = d;
        groups.push({ district: d, bars: [] });
      }
      groups[groups.length - 1].bars.push(bar);
    }
    return groups;
  }, [sortedBars, searchQuery]);

  const row = (bar: PubLocation) => (
    <BarRow
      key={bar.id}
      bar={bar}
      selected={selectedIds?.has(bar.id) ?? false}
      selectionIndex={selectionIndex?.(bar.id) ?? null}
      cityColor={cityColor}
      onToggle={() => onPick(bar)}
    />
  );

  return (
    <>
      {/* Header: search + caller-supplied actions */}
      <div className="flex-shrink-0 bg-background border-b border-border px-4 py-3 pt-safe">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('map.searchBar')}
              className="pl-9 pr-9 h-10 text-sm"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {headerActions}
        </div>
      </div>

      {belowHeader}

      {/* Scrollable list */}
      <div className="flex-1 overflow-y-auto px-4 py-2 min-h-0">
        {above}
        {sortedBars.length === 0 ? (
          <div className="flex items-center justify-center py-8 text-muted-foreground text-sm">
            {t('map.noBarsFound')}
          </div>
        ) : districtGroups ? (
          districtGroups.map(group => (
            <div key={group.district}>
              <div className="sticky top-0 bg-background/95 backdrop-blur-sm py-1.5 z-10">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {group.district}
                </span>
              </div>
              {group.bars.map(row)}
            </div>
          ))
        ) : (
          sortedBars.map(row)
        )}
      </div>
    </>
  );
}

// Bar row component
function BarRow({
  bar,
  selected,
  selectionIndex,
  cityColor,
  onToggle,
}: {
  bar: PubLocation;
  selected: boolean;
  selectionIndex: number | null;
  cityColor: string;
  onToggle: () => void;
}) {
  const TypeIcon = TYPE_ICONS[bar.type] || Beer;

  return (
    <button
      onClick={onToggle}
      className={`w-full flex items-center gap-3 py-2.5 px-2 rounded-lg mb-0.5 text-left transition-colors tap-target ${
        selected
          ? 'bg-accent/50 border border-accent'
          : 'hover:bg-muted/50'
      }`}
    >
      <span className="flex items-center justify-center flex-shrink-0 w-7">
        <TypeIcon className="w-4 h-4" aria-hidden="true" />
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-foreground truncate">{bar.name}</div>
        <div className="text-xs text-muted-foreground truncate">{bar.address}</div>
      </div>
      <div className="flex-shrink-0">
        {selected && selectionIndex != null ? (
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white"
            style={{ background: cityColor }}
          >
            {selectionIndex}
          </div>
        ) : (
          <div className="w-7 h-7 rounded-full flex items-center justify-center border border-border text-muted-foreground">
            <Plus className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
    </button>
  );
}
