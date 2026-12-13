import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';

/** Ask before an action that replaces the course. False means the user backed out. */
export function useConfirmDiscard() {
  const { scores, penalties, players, gameStarted, isCustomCourse } = useGame();
  const { t } = useLanguage();

  return (dropsPlayers = false): boolean => {
    const atRisk = gameStarted || isCustomCourse
      || Object.keys(scores).length > 0 || Object.keys(penalties).length > 0
      || (dropsPlayers && players.length > 0);
    return !atRisk || window.confirm(t(dropsPlayers ? 'city.switchConfirm' : 'mode.switchConfirm'));
  };
}
