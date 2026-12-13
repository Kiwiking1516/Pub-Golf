/**
 * The app's own small control glyphs (arrows, plus, close ...). Picture icons are
 * enamel pins (PinIcon); these stay flat and take the text colour so they read at 12px.
 */
const LINES = {
  check: 'M5 13l4.5 4.5L19 7',
  'chevron-down': 'M6 9l6 6 6-6',
  'chevron-up': 'M6 15l6-6 6 6',
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-right': 'M9 5l7 7-7 7',
  'arrow-right': 'M4 12h15M13 6l6 6-6 6',
  'arrow-left': 'M20 12H5M11 6l-6 6 6 6',
  'arrow-down': 'M12 4v15M6 13l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  refresh: 'M19 9a7.5 7.5 0 0 0-13.5-1M19 4v5h-5M5 15a7.5 7.5 0 0 0 13.500 1M5 20v-5h5',
  reset: 'M5 5v5h5M5.500 10a7.500 7.500 0 1 1-.5 4',
  shuffle: 'M4 7h3.500l9 10H20M4 17h3.500l9-10H20M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500',
} as const;

const SHAPES = {
  'circle-dot': 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zm0 3.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 1 1 0-13zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
  copy: 'M9 3h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM3 8a1.500 1.500 0 0 1 3 0v10h10a1.500 1.500 0 0 1 0 3H5a2 2 0 0 1-2-2z',
  list: 'M3 4h3v3H3zM9 4h12v3H9zM3 10.500h3v3H3zM9 10.500h12v3H9zM3 17h3v3H3zM9 17h12v3H9z',
  locate: 'M10.500 1h3v3.200a8 8 0 0 1 6.300 6.300H23v3h-3.200a8 8 0 0 1-6.300 6.300V23h-3v-3.200a8 8 0 0 1-6.300-6.300H1v-3h3.200a8 8 0 0 1 6.300-6.300zM12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10zm0 2.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 1 1 0-5z',
  navigation: 'M21 3l-7.500 18-2.500-8-8-2.500z',
  route: 'M6 13a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM18 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM9.500 16h6a1.500 1.500 0 0 0 0-3h-7a3.500 3.500 0 0 1 0-7h6v2.500h-6a1 1 0 0 0 0 2h7a4 4 0 0 1 0 8h-6z',
  search: 'M10 2a8 8 0 1 0 4.400 14.700l4.800 4.800a1.700 1.700 0 0 0 2.400-2.400l-4.800-4.800A8 8 0 0 0 10 2zm0 3a5 5 0 1 1 0 10 5 5 0 1 1 0-10z',
  settings: 'M10 2h4l.6 2.600 1.600.7 2.300-1.400 2.800 2.800-1.400 2.300.7 1.600L23 11v4l-2.600.6-.7 1.600 1.400 2.300-2.800 2.800-2.300-1.400-1.600.7L14 24h-4l-.6-2.600-1.600-.7-2.300 1.400-2.800-2.800 1.400-2.300-.7-1.600L1 15v-4l2.600-.6.7-1.600-1.400-2.300 2.800-2.800 2.300 1.400 1.600-.7zM12 9a4 4 0 1 0 0 8 4 4 0 1 0 0-8z',
  share: 'M18 2a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7zM6 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7zM18 15a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7zM7 11l10-6 1.200 2-10 6zM8.200 11l10 6-1.200 2-10-6z',
  trash: 'M9 2h6l1 2h4a1.500 1.500 0 0 1 0 3H4a1.500 1.500 0 0 1 0-3h4zM5 9h14l-1 11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zm4 3v7h2v-7zm4 0v7h2v-7z',
  help: 'M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22zm0 3a8 8 0 1 1 0 16 8 8 0 1 1 0-16zm-.2 2.500c-2.300 0-3.800 1.400-4 3.500h2.700c.1-.8.6-1.300 1.300-1.300s1.300.5 1.300 1.200c0 .6-.3.9-1 1.400-1 .7-1.400 1.300-1.400 2.700v.5h2.600v-.4c0-.7.3-1 1.100-1.600 1-.7 1.700-1.600 1.700-2.800 0-1.900-1.700-3.200-4.300-3.200zM12 15.500a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 1 0 0-3.200z',
  map: 'M3 5l5-2v16l-5 2zM9.500 3l5 2v16l-5-2zM16 5l5-2v16l-5 2z',
  pin: 'M12 1a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8zm0 5a3 3 0 1 1 0 6 3 3 0 1 1 0-6z',
} as const;

export type GlyphName = keyof typeof LINES | keyof typeof SHAPES;

export default function Glyph({ name, className = 'w-4 h-4' }: { name: GlyphName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-glyph={name} className={`shrink-0 ${className}`}>
      {name in LINES
        ? <path d={LINES[name as keyof typeof LINES]} fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        : <path d={SHAPES[name as keyof typeof SHAPES]} fill="currentColor" fillRule="evenodd" />}
    </svg>
  );
}
