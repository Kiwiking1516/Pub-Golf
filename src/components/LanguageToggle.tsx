import { useLanguage } from '@/context/LanguageContext';
import PinIcon from '@/components/PinIcon';

export default function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useLanguage();

  return (
    <button
      onClick={() => setLang(lang === 'de' ? 'en' : 'de')}
      className={`flex items-center gap-1.5 text-sm tap-target transition-all active:scale-95 ${className}`}
      aria-label="Switch language"
    >
      <PinIcon name="flag-de" className={`w-6 h-6 transition-all ${lang === 'de' ? 'opacity-100 scale-110' : 'opacity-50 scale-90'}`} />
      <span className="text-muted-foreground text-[10px] font-bold">/</span>
      <PinIcon name="flag-gb" className={`w-6 h-6 transition-all ${lang === 'en' ? 'opacity-100 scale-110' : 'opacity-50 scale-90'}`} />
    </button>
  );
}
