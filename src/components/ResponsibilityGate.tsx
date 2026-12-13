import { useEffect, useState } from 'react';
import { Footprints, MapPin, Share2 } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { CITIES } from '@/data/cities';
import LanguageToggle from './LanguageToggle';

// Storage keys kept stable from the previous build so returning users
// who already dismissed the gate continue to see the app directly.
const SESSION_KEY = 'pubgolf-responsibility-accepted-v1';
const PERMANENT_KEY = 'pubgolf-responsibility-no-show-v1';

interface ResponsibilityGateProps {
  children: React.ReactNode;
}

interface Pill {
  icon: React.ReactNode;
  titleKey: string;
  descKey: string;
}

export default function ResponsibilityGate({ children }: ResponsibilityGateProps) {
  const { t } = useLanguage();
  const [accepted, setAccepted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PERMANENT_KEY) === 'true' || sessionStorage.getItem(SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [doNotShow, setDoNotShow] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(PERMANENT_KEY) === 'true' || sessionStorage.getItem(SESSION_KEY) === 'true') setAccepted(true);
    } catch { /* ignore storage errors in private browsing */ }
  }, []);

  const handleAccept = () => {
    try {
      if (doNotShow) {
        localStorage.setItem(PERMANENT_KEY, 'true');
      } else {
        sessionStorage.setItem(SESSION_KEY, 'true');
      }
    } catch { /* ignore storage errors in private browsing */ }
    setAccepted(true);
  };

  if (accepted) return <>{children}</>;

  const pills: Pill[] = [
    { icon: <Footprints className="w-6 h-6" aria-hidden="true" />, titleKey: 'welcome.pill1.title', descKey: 'welcome.pill1.desc' },
    { icon: <MapPin className="w-6 h-6" aria-hidden="true" />, titleKey: 'welcome.pill2.title', descKey: 'welcome.pill2.desc' },
    { icon: <Share2 className="w-6 h-6" aria-hidden="true" />, titleKey: 'welcome.pill3.title', descKey: 'welcome.pill3.desc' },
  ];

  return (
    <div
      className="fixed inset-0 z-[9999] bg-deep-green flex flex-col items-center justify-center p-6 overflow-y-auto"
      style={{ minHeight: 'var(--app-height, 100vh)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div className="w-full max-w-md bg-card border-2 border-border rounded-2xl p-6 my-auto animate-fade-in">
        <h1
          id="welcome-title"
          className="font-display text-2xl font-bold text-foreground mb-6 text-center"
        >
          {t('welcome.title')}
        </h1>

        <ul className="space-y-3 mb-6">
          {pills.map(pill => (
            <li
              key={pill.titleKey}
              className="flex items-center gap-3 p-3 rounded-xl bg-background/40 border border-border/60"
            >
              <span className="flex-shrink-0 w-10 h-10 rounded-full bg-gold/15 text-gold flex items-center justify-center">
                {pill.icon}
              </span>
              <span className="flex flex-col">
                <span className="font-semibold text-foreground leading-tight">{t(pill.titleKey).replace('{n}', String(CITIES.length))}</span>
                <span className="text-sm text-foreground/70 leading-snug">{t(pill.descKey)}</span>
              </span>
            </li>
          ))}
        </ul>

        <button
          onClick={handleAccept}
          className="w-full py-3 rounded-xl bg-gold text-background font-bold tap-target transition-transform active:scale-[0.98]"
        >
          {t('welcome.cta')}
        </button>

        <p className="mt-4 text-xs text-foreground/60 text-center leading-relaxed">
          {t('welcome.responsibilityFooter')}
        </p>

        <label className="flex items-center justify-center gap-2 mt-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={doNotShow}
            onChange={e => setDoNotShow(e.target.checked)}
            className="w-4 h-4 accent-gold rounded"
          />
          <span className="text-xs text-foreground/70">{t('welcome.doNotShow')}</span>
        </label>

        <div className="mt-4 flex justify-center">
          <LanguageToggle />
        </div>

        <div className="mt-3 flex justify-center gap-4">
          <a href="/#/privacy" className="text-xs text-foreground/40 hover:text-foreground/60 transition-colors">{t('footer.privacy')}</a>
          <a href="/#/imprint" className="text-xs text-foreground/40 hover:text-foreground/60 transition-colors">{t('footer.imprint')}</a>
        </div>
      </div>
    </div>
  );
}
