import { CircleDot, Lock, LocateFixed, MoveRight, Route } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import type { PremiumFeature } from './Paywall';

// Same slots as the real tools (MapAreaSelect / MapCourseBuilder / MapSprintSelect),
// so free users see where the premium tools live; tapping opens the paywall.
const TOOLS: { top: string; icon: typeof Route; feature: PremiumFeature; titleKey: string }[] = [
  { top: 'top-20', icon: CircleDot, feature: 'builder', titleKey: 'map.selectArea' },
  { top: 'top-32', icon: Route, feature: 'builder', titleKey: 'map.buildCourse' },
  { top: 'top-44', icon: MoveRight, feature: 'builder', titleKey: 'sprint.title' },
  { top: 'top-56', icon: LocateFixed, feature: 'gps', titleKey: 'premium.feature.gps' },
];

export default function LockedMapTools({ onLocked }: { onLocked: (f: PremiumFeature) => void }) {
  const { t } = useLanguage();
  return (
    <>
      {TOOLS.map(({ top, icon: Icon, feature, titleKey }) => (
        <button
          key={titleKey}
          onClick={() => onLocked(feature)}
          className={`absolute ${top} right-2.5 z-[1000] w-10 h-10 rounded-lg flex items-center justify-center shadow-lg bg-card text-foreground/70`}
          title={t(titleKey)}
          aria-label={`${t(titleKey)} (Premium)`}
        >
          <Icon className="w-5 h-5" />
          <Lock className="absolute -bottom-1 -left-1 w-3.5 h-3.5 p-0.5 rounded-full bg-gold text-background" aria-hidden="true" />
        </button>
      ))}
    </>
  );
}
