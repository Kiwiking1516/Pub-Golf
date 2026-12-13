import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { getCityById, getCityAccentCSS, getSecondCourseInfo } from '@/data/cities';
import { getCourseInfo } from '@/data/courses';
import { ChevronLeft, Beer, CupSoda } from 'lucide-react';
import LanguageToggle from './LanguageToggle';
import { Switch } from '@/components/ui/switch';
import { neutralizeDrinkLabel } from '@/utils/alcoholFree';

export default function ModeSelect() {
  const { city, mode, setMode, clearCity, alcoholFreeMode, setAlcoholFreeMode,
          holes, scores, gameStarted } = useGame();
  const { t, lang } = useLanguage();

  // Picking a *different* mode rebuilds the course and discards scores. Ask
  // first when that would throw away a game in progress; re-picking the current
  // mode just resumes it and needs no prompt.
  const hasProgress = gameStarted || holes.length > 0 || Object.keys(scores).length > 0;
  const chooseMode = (next: 'biergolf' | 'biergarten') => {
    if (next !== mode && hasProgress && !window.confirm(t('mode.switchConfirm'))) return;
    setMode(next);
  };

  if (!city) return null;
  const cityConfig = getCityById(city);
  if (!cityConfig) return null;

  const bgInfo = getCourseInfo(city, 'biergolf');
  const gartenInfo = getCourseInfo(city, 'biergarten');
  const rawCourse = getSecondCourseInfo(city);
  const accentCSS = getCityAccentCSS(cityConfig);
  const accentStyle = { color: `hsl(${accentCSS})` };
  const borderGoldStyle = { borderColor: `hsl(${accentCSS} / 0.3)` };

  // Translated second course fields
  const scName = t(`course2.${city}.name`);
  const scTagline = t(`course2.${city}.tagline`);
  const scDrink = neutralizeDrinkLabel(t(`course2.${city}.drink`), alcoholFreeMode, lang);
  const bgDrink = alcoholFreeMode ? t('mode.mix.af') : t('mode.mix');
  const scWarningKey = `course2.${city}.warning`;
  const scWarning = t(scWarningKey) !== scWarningKey ? t(scWarningKey) : undefined;
  const scTipKey = `course2.${city}.tip`;
  const scTip = t(scTipKey) !== scTipKey ? t(scTipKey) : undefined;
  const scLoreKey = `course2.${city}.lore`;
  const scLore = t(scLoreKey) !== scLoreKey ? t(scLoreKey) : undefined;

  return (
    <div className="flex flex-col items-center px-6 pb-safe pt-safe bg-deep-green overflow-y-auto" style={{ height: 'var(--app-height)' }}>
      <div className="grid grid-cols-[auto_1fr_auto] items-center w-full mb-3 gap-2">
        <button onClick={clearCity} className="text-muted-foreground flex items-center gap-1 text-sm tap-target">
          <ChevronLeft className="w-4 h-4" /> {t('mode.back')}
        </button>
        <h1 className="font-display text-xl font-bold text-center" style={accentStyle}>
          {cityConfig.emoji} {cityConfig.name}
        </h1>
        <LanguageToggle />
      </div>

      <div className="animate-fade-in text-center mb-8">
        <p className="font-display text-xl text-foreground">{t('mode.pubgolf')}</p>
        <p className="text-muted-foreground text-sm mt-1">{t('mode.choose')}</p>
      </div>

      <div className="w-full max-w-sm space-y-5 animate-fade-in">
        {/* Biergolf */}
        <button
          onClick={() => chooseMode('biergolf')}
          className="w-full text-left p-5 rounded-xl border-2 bg-card hover:glow-gold transition-all duration-300 tap-target group"
          style={borderGoldStyle}>
          <div className="flex items-start justify-between mb-3">
            <Beer className="w-8 h-8" aria-hidden="true" />
            <span className="text-xs font-bold px-3 py-1 rounded-full text-primary-foreground" style={{ background: `hsl(${accentCSS})` }}>
              {bgInfo.holes} {t('mode.holes')}
            </span>
          </div>
          <h2 className="font-display text-xl font-bold mb-1" style={accentStyle}>{t('mode.pubgolf')}</h2>
          <p className="text-foreground text-sm mb-3">{bgInfo.holes} {t('mode.bars')}</p>
          <div className="flex items-center gap-4 text-muted-foreground text-xs">
            <span>Par {bgInfo.par}</span>
            <span>•</span>
            <span>{bgDrink}</span>
          </div>
        </button>

        {/* City-specific second course */}
        <button
          onClick={() => chooseMode('biergarten')}
          className="w-full text-left p-5 rounded-xl border-2 border-secondary/30 bg-card hover:border-secondary hover:glow-green transition-all duration-300 tap-target group">
          <div className="flex items-start justify-between mb-3">
            <span className="text-3xl">{rawCourse.emoji}</span>
            <span className="gradient-green text-secondary-foreground text-xs font-bold px-3 py-1 rounded-full">{gartenInfo.holes} {t('mode.holes')}</span>
          </div>
          <h2 className="font-display text-xl font-bold text-secondary mb-1">{scName}</h2>
          <p className="text-foreground text-sm mb-3">{scTagline}</p>
          <div className="flex items-center gap-4 text-muted-foreground text-xs">
            <span>Par {gartenInfo.par}</span>
            <span>•</span>
            <span>{scDrink}</span>
          </div>
          {scWarning && <p className="text-penalty text-[11px] mt-2 font-medium">{scWarning}</p>}
          {scTip && <p className="text-score-birdie text-[11px] mt-2">{scTip}</p>}
        </button>
      </div>

      {/* Alcohol-Free Mode toggle */}
      <div className="w-full max-w-sm mt-5 p-4 rounded-xl border border-border bg-card flex items-start gap-3 animate-fade-in">
        <div className="flex-1 min-w-0">
          <div className="text-foreground text-sm font-bold inline-flex items-center gap-1.5">
            <CupSoda className="w-4 h-4" aria-hidden="true" />{t('af.title')}
          </div>
          <p className="text-muted-foreground text-[11px] mt-0.5 leading-snug">{t('af.desc')}</p>
        </div>
        <Switch checked={alcoholFreeMode} onCheckedChange={setAlcoholFreeMode} />
      </div>

      {scLore && (
        <p className="text-muted-foreground/60 text-xs mt-6 text-center max-w-sm italic leading-relaxed">
          {scLore}
        </p>
      )}

      <p className="text-muted-foreground/40 text-xs mt-4 text-center">{t('mode.footer')}</p>
    </div>
  );
}
