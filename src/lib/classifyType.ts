const TYPE_KEYWORDS: Record<string, string[]> = {
  brauhaus: ['brauhaus', 'bräuhaus', 'brauerei', 'brewery', 'brewhouse', 'brewing', 'brewpub', 'bräu'],
  biergarten: ['biergarten', 'beer garden', 'garden bar', 'rooftop', 'terrasse', 'strandbar'],
  irish: ['irish', 'celtic', 'shamrock', 'dublin', 'kelly', 'murphy', 'paddy', "o'brien", 'guinness'],
  craft: ['craft', 'tap', 'taproom', 'hop', 'brewdog', 'ale house'],
  cocktailbar: ['cocktail', 'lounge', 'mixology', 'speakeasy', 'gin'],
  sportbar: ['sport', 'match', 'goal', 'stadium', 'football', 'rugby', 'fußball'],
  szene: ['club', 'disco', 'nightclub', 'dance', 'techno', 'underground'],
};

// Short words that appear inside unrelated names ("Zaginiony" ⊃ gin, "Shop" ⊃ hop): whole word only.
const WHOLE_WORD = new Set(['gin', 'tap', 'hop', 'goal', 'match', 'club', 'dance']);
// German compounds ("Hofbräuhaus") legitimately carry the keyword mid-word: plain substring.
const SUBSTRING_OK = new Set(['brauhaus']);

const norm = (s: string) =>
  ' ' + s.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ') + ' ';

function matches(type: string, kw: string, text: string, haystack: string): boolean {
  if (SUBSTRING_OK.has(type)) return text.includes(kw);
  const k = norm(kw).trimEnd(); // ' ' + keyword, so the left edge must be a word start
  return haystack.includes(WHOLE_WORD.has(kw) ? k + ' ' : k); // others may continue ("sports", "cocktails")
}

export function classifyType(name: string, tags: Record<string, string>): string {
  const fields = [name, tags.cuisine ?? '', tags.description ?? ''];
  const text = fields.join(' ').toLowerCase();
  const haystack = fields.map(norm).join(''); // each field ends/starts with a space, so a phrase can't span two fields
  if (tags.amenity === 'biergarten') return 'biergarten';
  for (const [type, keywords] of Object.entries(TYPE_KEYWORDS)) {
    if (keywords.some(kw => matches(type, kw, text, haystack))) return type;
  }
  if (tags.amenity === 'pub') return 'kneipe';
  if (tags.amenity === 'nightclub') return 'szene';
  return 'bar';
}
