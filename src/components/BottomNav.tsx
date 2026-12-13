import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { TabType } from '@/types/game';
import PinIcon from '@/components/PinIcon';

export default function BottomNav() {
  const { activeTab, setActiveTab, isGreenMode } = useGame();
  const { t } = useLanguage();

  const tabs: { id: TabType; labelKey: string; icon: string }[] = [
    { id: 'spieler', labelKey: 'nav.players', icon: 'tab-players' },
    { id: 'kurs', labelKey: 'nav.course', icon: 'tab-course' },
    { id: 'spiel', labelKey: 'nav.game', icon: 'tab-game' },
    { id: 'map', labelKey: 'nav.map', icon: 'tab-map' },
    { id: 'karte', labelKey: 'nav.score', icon: 'tab-score' },
  ];

  return (
    <nav className="bg-card border-t border-border safe-bottom">
      <div className="flex">
        {tabs.map(tab => {
          const active = activeTab === tab.id;
          const activeColor = isGreenMode ? 'text-green-accent' : 'text-gold';
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 tap-target transition-colors ${active ? activeColor : 'text-sand'}`}
            >
              <PinIcon name={tab.icon} className={`w-7 h-7 ${active ? '' : 'opacity-60'}`} />
              <span className="text-[10px] font-bold">{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
