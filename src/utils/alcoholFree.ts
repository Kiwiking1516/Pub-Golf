import type { Language } from '@/context/LanguageContext';

// Tokens that indicate an alcoholic drink reference.
// Matched as whole words, case-insensitive. Also matches German compound forms (e.g. "Bier" inside "Apfelwein"-style is rare; we keep tokens strict).
const DRINK_TOKENS = [
  // English beer / cider
  'beer', 'beers', 'pint', 'ale', 'stout', 'ipa', 'lager', 'cider', 'craft',
  'newcastle brown', 'guinness',
  // Spirits & cocktails
  'cocktail', 'longdrink', 'whisky', 'whiskey', 'schnaps', 'schnapps', 'likör', 'likor',
  'caipirinha', 'margarita', 'spritz',
  // German beer vocab
  'bier', 'bieren', 'maß', 'mass', 'stange', 'geripptes',
  'kölsch', 'kolsch',
  'hell', 'helles',                              // pale lager style
  'weisse', 'weissbier', 'weißbier',             // wheat beer
  'weizen', 'hefeweizen', 'weizenbier',
  'pils', 'pilsner', 'pilsener',
  'lagerbier',                                   // compound form — "lager" alone can't match inside it
  'märzen', 'marzen', 'festbier',
  'dunkel', 'bockbier', 'salvator', 'edelstoff',
  // German / Hamburg brands
  'augustiner', 'paulaner', 'hofbräu', 'hofbrau',
  'löwenbräu', 'lowenbrau', 'franziskaner',
  'astra', 'jever', 'binding',
  // Frankfurt apple wine
  'apfelwein', 'äbbelwoi', 'ebbelwoi', 'apple wine', 'äppler', 'bembel',
];

const PENALTY_PATTERNS_DE = [
  { re: /Strafschluck/g, replace: 'Strafpunkt' },
  { re: /Strafschlucke/g, replace: 'Strafpunkte' },
];

const PENALTY_PATTERNS_EN = [
  { re: /Penalty sips/gi, replace: 'Penalty points' },
  { re: /Penalty sip/gi, replace: 'Penalty point' },
];

/**
 * Replace alcohol-related labels with neutral terms when alcohol-free mode is on.
 * Returns the original string when the flag is off.
 */
export function neutralizeDrinkLabel(
  original: string,
  alcoholFreeMode: boolean,
  lang: Language = 'de',
): string {
  if (!alcoholFreeMode || !original) return original;

  const neutralWord = lang === 'en' ? 'Drink' : 'Getränk';
  let out = original;

  // Replace each token (case-insensitive, word-ish boundary)
  for (const token of DRINK_TOKENS) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Use a unicode-aware boundary: not a letter on either side
    const re = new RegExp(`(^|[^\\p{L}])(${escaped})(?=$|[^\\p{L}])`, 'giu');
    out = out.replace(re, (_m, pre) => `${pre}${neutralWord}`);
  }

  // Collapse possible duplicate "Drink Drink" / "Getränk Getränk" after substitutions
  out = out.replace(/\b(Drink|Getränk)(\s+\1)+/gi, '$1');

  // ...and duplicates left either side of a connector. "Pint of Lager" replaces both
  // "pint" and "lager", which produced the user-visible nonsense "Getränk of Getränk"
  // on most UK holes — in the default alcohol-free state, which is what a reviewer sees.
  const connectors = 'of|vom|von|aus|mit|and|or|und|oder|de|del|da';
  out = out.replace(
    new RegExp(`\\b(Drink|Getränk)\\b(?:\\s+(?:${connectors})\\s+\\1\\b)+`, 'gi'),
    '$1',
  );

  // Penalty terms
  const penaltyPatterns = lang === 'en' ? PENALTY_PATTERNS_EN : PENALTY_PATTERNS_DE;
  for (const { re, replace } of penaltyPatterns) {
    out = out.replace(re, replace);
  }

  return out;
}
