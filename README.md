<img src="docs/icon.png" width="96" alt="PubGolf icon">

# PubGolf

Plan a walking route between pubs and score it like a round of golf, on one phone, with no accounts.

<p>
  <img src="docs/screenshots/courses.jpg" width="240" alt="Course selection for Munich with Alcohol-Free Mode switched on">
  <img src="docs/screenshots/map.jpg" width="240" alt="18-hole walking route on a map of Munich">
  <img src="docs/screenshots/scorecard.jpg" width="240" alt="Scorecard comparing players against par">
</p>

**Status:** version 1.1.2. Not available on the App Store. The web build runs at
<https://pub-golf-munich.vercel.app>.

## Features

- Preset courses, with par per venue.
- Walking route on an OpenStreetMap map.
- Live scorecard for several players.
- Alcohol-Free Mode, on by default.
- German and English.
- 13 cities in Germany, the UK and Ireland.
- Premium (one-time in-app purchase, iOS only): map course builders and sharing your own courses.
  Premium stays locked in the web build.

## Requirements

- [Bun](https://bun.sh) 1.3 to build.
- For iOS: a Mac with Xcode. The app targets iPhone, iOS 15 or later.

## Install from source

```sh
git clone https://github.com/Kiwiking1516/Pub-Golf.git
cd Pub-Golf
bun install
bun run dev
```

The dev server prints its address. For iOS:

```sh
bun run build
bun x cap sync ios
bun x cap open ios
```

## Data and network

Players and scores stay on the device (browser storage). There is no app backend.

The app contacts:

| Service | For |
|---|---|
| `tile.openstreetmap.org` | map tiles |
| `routing.openstreetmap.de` | walking routes |
| Overpass API (`overpass-api.de` and two mirrors) | venue search in an area |
| `fonts.googleapis.com` | web fonts |
| Apple Maps or Google Maps | only when you tap to navigate |

## Uninstall

Delete the app. For the web build, clear the site's data in your browser.

## Troubleshooting and known limits

- Map tiles and walking routes need a connection.
- The free routing server rate-limits; some legs can show as straight lines.
- Venue data comes from OpenStreetMap and may be out of date.

## Development

```sh
bun run test
bun run build
bun run lint
```

| Path | Content |
|---|---|
| `src/` | React app (TypeScript, Vite, Tailwind, shadcn/ui) |
| `src/data/` | venue database, courses, translations |
| `scripts/` | OpenStreetMap scrapers that build the venue database |
| `ios/` | Capacitor iOS project |

## Contributing, security, licence, credits

Bug reports and ideas are welcome as issues. Pull requests are not accepted, see
[CONTRIBUTING.md](CONTRIBUTING.md).

Report security problems privately, see [SECURITY.md](SECURITY.md).

Not open source: all rights reserved, see [LICENSE](LICENSE). Third-party code and data keep their own licences, see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Venue data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

Drink responsibly. 18+ or the legal drinking age where you are.
