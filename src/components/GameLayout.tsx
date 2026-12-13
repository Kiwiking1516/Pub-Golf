import { useState } from 'react';
import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { getCityById, getCityAccentCSS, getSecondCourseInfo } from '@/data/cities';
import { ChevronLeft, HelpCircle, Settings, Beer, CupSoda, Crown, RotateCcw } from 'lucide-react';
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
import Paywall from './Paywall';
import { useToast } from '@/hooks/use-toast';
import { canPurchase, restorePurchases, useEntitlements } from '@/hooks/useEntitlements';

export default function GameLayout() {
  const { activeTab, clearMode, mode, isGreenMode, city, alcoholFreeMode, setAlcoholFreeMode } = useGame();
  const { t } = useLanguage();
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const { isPremium } = useEntitlements();
  const { toast } = useToast();

  const handleRestore = async () => {
    setRestoring(true);
    try {
      toast({ title: t((await restorePurchases()) ? 'premium.restored' : 'premium.restoreFailed') });
    } catch {
      toast({ title: t('premium.restoreFailed') });
    } finally {
      setRestoring(false);
    }
  };
  const cityConfig = city ? getCityById(city) : null;
  const accentCSS = cityConfig ? getCityAccentCSS(cityConfig) : '46 65% 52%';
  const accentStyle = isGreenMode ? {} : { color: `hsl(${accentCSS})` };
  const accentClass = isGreenMode ? 'text-secondary' : '';

  const secondCourseRaw = city ? getSecondCourseInfo(city) : null;
  const courseName = isGreenMode && city
    ? `${secondCourseRaw?.emoji || ''} ${t(`course2.${city}.name`)}`
    : <span className="inline-flex items-center gap-1 justify-center"><Beer className="w-4 h-4" aria-hidden="true" />Pub Golf</span>;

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
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              onClick={() => setHelpOpen(true)}
              className="text-sand hover:text-foreground transition-colors tap-target p-1"
              aria-label={t('help.title')}
            >
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="text-sand hover:text-foreground transition-colors tap-target p-1"
              aria-label={t('af.settings')}
            >
              <Settings className="w-5 h-5" />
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
                <CupSoda className="w-4 h-4" aria-hidden="true" />{t('af.title')}
              </div>
              <p className="text-muted-foreground text-[11px] mt-1 leading-snug">{t('af.desc')}</p>
            </div>
            <Switch checked={alcoholFreeMode} onCheckedChange={setAlcoholFreeMode} />
          </div>
          {canPurchase() && (
          <div className="mt-3 p-4 rounded-xl border border-border bg-background">
            <div className="flex items-center justify-between">
              <div className="text-foreground text-sm font-bold inline-flex items-center gap-1.5">
                <Crown className={`w-4 h-4 ${isPremium ? 'text-gold' : ''}`} aria-hidden="true" />PubGolf Premium
              </div>
              <span className="text-[11px] text-muted-foreground">{t(isPremium ? 'premium.status.active' : 'premium.status.free')}</span>
            </div>
            {!isPremium && (
              <button
                onClick={() => setPaywallOpen(true)}
                className="w-full mt-3 bg-gold text-background font-bold text-sm py-2.5 rounded-md tap-target hover:opacity-90 transition-opacity"
              >
                {t('premium.unlock')}
              </button>
            )}
            <button
              onClick={handleRestore}
              disabled={restoring}
              className="w-full mt-2 text-muted-foreground text-xs inline-flex items-center justify-center gap-1.5 tap-target hover:text-foreground transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {restoring ? t('premium.restoring') : t('premium.restore')}
            </button>
          </div>
          )}
        </SheetContent>
      </Sheet>
      <Paywall open={paywallOpen} onClose={() => setPaywallOpen(false)} />
    </div>
  );
}
