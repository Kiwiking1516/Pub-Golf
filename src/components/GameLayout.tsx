import { useState } from 'react';
import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { getCityById, getCityAccentCSS } from '@/data/cities';
import PlayerTab from './PlayerTab';
import CourseTab from './CourseTab';
import GameTab from './GameTab';
import MapTab from './MapTab';
import ScorecardTab from './ScorecardTab';
import BottomNav from './BottomNav';
import LanguageToggle from './LanguageToggle';
import HowToSheet from './HowToSheet';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import PinIcon from '@/components/PinIcon';
import Glyph from '@/components/Glyph';

export default function GameLayout() {
  const { activeTab, clearMode, mode, isGreenMode, city, alcoholFreeMode, setAlcoholFreeMode } = useGame();
  const { t } = useLanguage();
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const cityConfig = city ? getCityById(city) : null;
  const accentCSS = cityConfig ? getCityAccentCSS(cityConfig) : '46 65% 52%';
  const accentStyle = isGreenMode ? {} : { color: `hsl(${accentCSS})` };
  const accentClass = isGreenMode ? 'text-secondary' : '';
  const courseName = isGreenMode && city
    ? t(`course2.${city}.name`)
    : <span className="inline-flex items-center gap-1 justify-center"><PinIcon name="tab-game" className="w-5 h-5" />Pub Golf</span>;

  const tabContent: Record<string, React.ReactNode> = {
    spieler: <PlayerTab />,
    kurs: <CourseTab />,
    spiel: <GameTab />,
    map: <MapTab />,
    karte: <ScorecardTab />,
  };

  return (
    <div className="flex flex-col bg-background" style={{ height: 'var(--app-height)' }}>
      <header className="bg-card border-b border-border px-4 header-safe">
        <div className="relative flex items-center">
          <div className="flex items-center gap-0.5 z-10 shrink-0">
            <button
              onClick={clearMode}
              className="text-muted-foreground hover:text-foreground transition-colors tap-target p-1"
              aria-label={t('game.back')}
            >
              <Glyph name="chevron-left" className="w-5 h-5" />
            </button>
            <button
              onClick={() => setHelpOpen(true)}
              className="text-sand hover:text-foreground transition-colors tap-target p-1"
              aria-label={t('help.title')}
            >
              <Glyph name="help" className="w-5 h-5" />
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="text-sand hover:text-foreground transition-colors tap-target p-1"
              aria-label={t('af.settings')}
            >
              <Glyph name="settings" className="w-5 h-5" />
            </button>
          </div>
          <h1 className={`absolute inset-x-0 font-display font-bold text-center truncate pointer-events-none ${accentClass}`} style={accentStyle}>
            {courseName}
          </h1>
          <div className="ml-auto z-10 shrink-0">
            <LanguageToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-hidden">
        {tabContent[activeTab]}
      </main>

      <BottomNav />
      <HowToSheet open={helpOpen} onClose={() => setHelpOpen(false)} />

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side="right" className="bg-card border-border pt-safe">
          <SheetHeader>
            <SheetTitle>{t('af.settings')}</SheetTitle>
          </SheetHeader>
          <div className="mt-6 p-4 rounded-xl border border-border bg-background flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-foreground text-sm font-bold inline-flex items-center gap-1.5">
                <PinIcon name="moment-alcoholfree" className="w-5 h-5" />{t('af.title')}
              </div>
              <p className="text-muted-foreground text-[11px] mt-1 leading-snug">{t('af.desc')}</p>
            </div>
            <Switch checked={alcoholFreeMode} onCheckedChange={setAlcoholFreeMode} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
