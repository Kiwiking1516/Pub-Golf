import { shuffle } from '@/data/pubs';
import { getRulesForCity } from '@/data/rules';
import { CityId, Hole, HoleFlag, PubLocation } from '@/types/game';

/**
 * Turn an already-ordered list of pubs into playable holes.
 *
 * Was copy-pasted verbatim in MapAreaSelect and MapCourseBuilder; MapSprintSelect
 * would have been copy #3. Callers keep their own side effects (setMode, toasts) —
 * this only builds the array.
 *
 * The order of `pubs` is respected as-is: hole 1 is pubs[0]. Routing/ordering is
 * the caller's business (nearest-neighbour for the blob builders, corridor
 * progress for PubSprint).
 */
export function buildHolesFromPubs(pubs: PubLocation[], city: CityId | null): Hole[] {
  const eligibleRules = getRulesForCity(city).filter(r => r.id !== 'doppeltes-loch');
  const shuffledRules = shuffle(eligibleRules);
  let ruleIdx = 0;

  const now = new Date();
  now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);

  const holes: Hole[] = pubs.map((pub, i) => {
    let flags: HoleFlag[] = [];
    if (i === 0) flags = ['signature'];
    else if (i === pubs.length - 1) flags = ['finale'];

    const activeRules: string[] = [];
    if (i > 0 && i < pubs.length - 1 && Math.random() < 0.4 && ruleIdx < shuffledRules.length) {
      activeRules.push(shuffledRules[ruleIdx].id);
      ruleIdx++;
    }

    const time = new Date(now.getTime() + i * 45 * 60000);
    const hh = String(time.getHours()).padStart(2, '0');
    const mm = String(time.getMinutes()).padStart(2, '0');

    return {
      name: pub.name,
      drink: pub.drink,
      par: pub.suggestedPar,
      time: `${hh}:${mm}`,
      flags,
      activeRules,
      lat: pub.lat,
      lng: pub.lng,
      barId: pub.id,
    };
  });

  // Add turn flag to random middle hole
  const middleIndices = holes
    .map((_, i) => i)
    .filter(i => i > 0 && i < holes.length - 1 && holes[i].flags.length === 0);
  if (middleIndices.length > 0) {
    const turnIdx = middleIndices[Math.floor(Math.random() * middleIndices.length)];
    holes[turnIdx].flags = ['turn'];
  }

  return holes;
}
