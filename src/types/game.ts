export type CityId = 'münchen' | 'frankfurt' | 'hamburg' | 'köln' | 'berlin' | 'london' | 'manchester' | 'liverpool' | 'brighton' | 'newcastle' | 'edinburgh' | 'bristol' | 'dublin' | 'krakow';
export type RegionId = 'de' | 'uk' | 'pl';
export type GameMode = 'biergolf' | 'biergarten';
export type TabType = 'spieler' | 'kurs' | 'spiel' | 'map' | 'karte';
export type HoleFlag = 'signature' | 'turn' | 'finale';
export type RuleType = 'handicap' | 'bonus' | 'fun' | 'special';

export interface CityConfig {
  id: CityId;
  name: string;
  emoji: string;
  tagline: string;
  accentHue: number;
  accentSaturation: number;
  accentLightness: number;
  region: RegionId;
}

export interface Hole {
  name: string;
  drink: string;
  par: number;
  time: string;
  flags: HoleFlag[];
  activeRules: string[];
  lat?: number;
  lng?: number;
  barId?: string;
}

export interface Rule {
  id: string;
  emoji: string;
  name: string;
  type: RuleType;
  shortEffect: string;
  description: string;
  /** If set, rule only applies when the selected city is in one of these regions. */
  regions?: RegionId[];
  /** If set, rule only applies when the selected city matches one of these IDs. */
  cities?: CityId[];
  // A rule is universal if BOTH regions and cities are undefined/empty.
  // If either is set, the rule applies when the city OR its region matches.
}

export interface PubLocation {
  id: string;
  city: string;
  name: string;
  address: string;
  district?: string;
  lat: number;
  lng: number;
  type: 'bar' | 'brauhaus' | 'biergarten' | 'irish' | 'craft' | 'kneipe' | 'cocktailbar' | 'sportbar' | 'szene';
  drink: string;
  suggestedPar: number;
  tags: string[];
  notes?: string;
}

/**
 * Which screen is showing. Tracked explicitly so that going back is pure
 * navigation — previously the router derived the screen from which fields were
 * non-null, so the only way to show a previous screen was to delete the data
 * below it, which wiped the game in progress.
 */
export type Screen = 'region' | 'city' | 'mode' | 'game';

export interface GameState {
  screen: Screen;
  region: RegionId | null;
  city: CityId | null;
  mode: GameMode | null;
  players: string[];
  holes: Hole[];
  scores: Record<string, Record<number, number>>;
  penalties: Record<string, Record<number, number>>;
  currentHole: number;
  activeTab: TabType;
  gameStarted: boolean;
  surpriseMode: boolean;
  alcoholFreeMode: boolean;
  isCustomCourse: boolean;
}
