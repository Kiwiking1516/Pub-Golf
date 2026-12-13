// The app's own enamel-pin icon set, served from public/emoji/.
// File names are ASCII: umlauts in URLs break between NFC and NFD file systems.
export const pinSrc = (name: string) =>
  `/emoji/${name.normalize('NFC').replace(/ü/g, 'ue').replace(/ö/g, 'oe')}.svg`;

const VENUE_TYPES = ['brauhaus', 'kneipe', 'bar', 'biergarten', 'cocktailbar', 'irish', 'sportbar', 'szene', 'craft'];

/** Icon name for a venue type; unknown types (hand-edited data) read as a plain pub. */
export const venueIcon = (type?: string) =>
  `venue-${type && VENUE_TYPES.includes(type) ? type : 'kneipe'}`;
