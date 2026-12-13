import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { CITIES } from '@/data/cities';
import LanguageToggle from './LanguageToggle';
import PinIcon from '@/components/PinIcon';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';

export default function RegionSelect() {
  const { setRegion, region } = useGame();
  const confirmDiscard = useConfirmDiscard();
  const { t } = useLanguage();

  const regions = [
    { id: 'de' as const, flag: 'flag-de', name: t('region.deName'), desc: t('region.deDesc') },
    { id: 'uk' as const, flag: 'flag-gb', name: t('region.ukName'), desc: t('region.ukDesc') },
    { id: 'pl' as const, flag: 'flag-pl', name: t('region.plName'), desc: t('region.plDesc') },
  ].filter(r => CITIES.some(c => c.region === r.id));

  return (
    <div className="flex flex-col items-center px-6 pb-safe pt-safe bg-deep-green overflow-y-auto" style={{ minHeight: 'var(--app-height)' }}>
      <div className="self-end mb-2">
        <LanguageToggle />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center w-full">
      <div className="animate-fade-in text-center mb-8">
        <h1 className="font-display text-4xl font-bold text-foreground mb-2 flex items-center justify-center gap-2"><PinIcon name="head-globe" className="w-9 h-9" />{t('region.title')}</h1>
        <p className="text-muted-foreground text-sm">{t('region.subtitle')}</p>
      </div>

      <div className="w-full max-w-sm space-y-4 animate-fade-in">
        {regions.map((r) => (
          <button
            key={r.id}
            onClick={() => { if (r.id === region || confirmDiscard(true)) setRegion(r.id); }}
            className="w-full text-left p-5 rounded-xl border-2 border-border bg-card hover:border-primary/50 transition-all duration-300 tap-target group"
          >
            <div className="flex items-center gap-4">
              <PinIcon name={r.flag} className="w-12 h-12" />
              <div className="flex-1 min-w-0">
                <h2 className="font-display text-xl font-bold text-foreground">{r.name}</h2>
                <p className="text-muted-foreground text-sm">{r.desc}</p>
              </div>
            </div>
          </button>
        ))}
      </div>

      <p className="text-muted-foreground/40 text-xs mt-4 text-center inline-flex items-center justify-center gap-1">
        <PinIcon name="tab-game" className="w-4 h-4" />Pub Golf
      </p>
      <p className="text-muted-foreground/60 text-[10px] mt-2 text-center max-w-xs px-4">{t('region.ageFooter')}</p>
      <p className="text-muted-foreground/60 text-[10px] mt-2 text-center">
        <a href="/#/privacy" className="hover:text-foreground transition-colors underline-offset-2 hover:underline">{t('footer.privacy')}</a>
        <span className="mx-1.5">·</span>
        <a href="/#/imprint" className="hover:text-foreground transition-colors underline-offset-2 hover:underline">{t('footer.imprint')}</a>
      </p>
      </div>
    </div>
  );
}
