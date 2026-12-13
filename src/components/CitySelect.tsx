import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { CITIES } from '@/data/cities';
import LanguageToggle from './LanguageToggle';
import PinIcon from '@/components/PinIcon';
import Glyph from '@/components/Glyph';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';

export default function CitySelect() {
  const { setCity, region, clearRegion, city: currentCity } = useGame();
  const confirmDiscard = useConfirmDiscard();
  const { t } = useLanguage();

  const filteredCities = CITIES.filter(c => c.region === region);

  return (
    <div className="flex flex-col items-center px-6 pb-safe pt-safe bg-deep-green overflow-y-auto overscroll-contain" style={{ height: 'var(--app-height)', WebkitOverflowScrolling: 'touch' }}>
      <div className="grid grid-cols-[auto_1fr_auto] items-center w-full mb-3 gap-2">
        <button onClick={clearRegion} className="text-muted-foreground flex items-center gap-1 text-sm tap-target">
          <Glyph name="chevron-left" className="w-4 h-4" /> {t('region.back')}
        </button>
        <h1 className="font-display text-xl font-bold text-foreground text-center">{t('city.title')}</h1>
        <LanguageToggle />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center w-full">
        <p className="text-muted-foreground text-sm mb-6 text-center animate-fade-in">
          {t(`city.subtitle.${region ?? 'de'}`)}
        </p>

        <div className="w-full max-w-sm space-y-3 animate-fade-in">
          {filteredCities.map((city) => {
            const accentStyle = { color: `hsl(${city.accentHue} ${city.accentSaturation}% ${city.accentLightness}%)` };
            const borderStyle = { borderColor: `hsl(${city.accentHue} ${city.accentSaturation}% ${city.accentLightness}% / 0.3)` };

            return (
              <button
                key={city.id}
                onClick={() => { if (city.id === currentCity || confirmDiscard(true)) setCity(city.id); }}
                className="w-full text-left p-4 rounded-xl border-2 bg-card hover:border-opacity-100 transition-all duration-300 tap-target group"
                style={borderStyle}>
                <div className="flex items-center gap-3">
                  <PinIcon name={`city-${city.id}`} className="w-10 h-10" />
                  <div className="flex-1 min-w-0">
                    <h2 className="font-display text-lg font-bold" style={accentStyle}>{t(`city.${city.id}.name`)}</h2>
                    <p className="text-muted-foreground text-xs truncate">{t(`city.${city.id}.tagline`)}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-muted-foreground/40 text-xs mt-4 text-center">{t('city.footer')}</p>
      </div>
    </div>
  );
}
