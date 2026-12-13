# Changelog

## Unreleased

### Fixed

- The app now asks before anything throws away a game: another region, city or course, loading a shared link, generating a course from the map, removing a player with scores, surprise mode and voting again.
- A broken shared link or saved game no longer leaves a blank screen.
- A full or blocked browser storage no longer blanks the app; it says that the game is not being saved.
- After removing the last player, a new player gets the Start button again.
- Help and settings sheets no longer open behind the map.
- The course builder's "List" button is no longer hidden under the iPhone status bar.
- Different pubs no longer share one id, so picking one no longer marks another (mostly London).
- A location answer that arrives late no longer overwrites what you picked since.
- The "Route" button in a map popup works every time, not once.
- Privacy and imprint can be read on the welcome screen, and their Back button works when opened directly.
- A broken shared link says so, a link pasted into the open app is read, and links containing "+" work.
- Double-tapping or tapping the start badge in PubSprint no longer puts the finish on the start.
- The area circle no longer disappears after switching language.
- Walking routes work on iOS 15.
- The Cologne scorecard table and Sorten vote can be scrolled to.
- Rolling a rule no longer claims "no rule" after adding one, or carries over to the next hole.
- Copying the share link says so when it fails.

### Changed
- Every emoji and stock line icon is replaced by the app's own: enamel pins for pictures (with a small bounce on tap) and flat control shapes for arrows, plus, close and the like.
- The code is now under the MIT licence.
- Every feature is free, in the app and on the web: map course builders, live GPS position and course sharing.

### Removed
- The in-app purchase, its paywall and the Restore Purchases button.

## 1.1.2

### Added
- Premium as a one-time in-app purchase (StoreKit 2), with Restore Purchases.
- iOS privacy manifest.

### Changed
- Premium is locked in the public web build.
- Paywall: single close button, safe-area padding.

## 1.1.1

### Added
- Kraków and a Poland region (personal builds only).

### Changed
- Xcode project renamed to Pub Golf.

### Fixed
- City scraper no longer drops Overpass queries silently.

## 1.1.0

### Added
- PubSprint, a course builder that only moves from start to finish.
- More Munich venues; real Liverpool data.

### Changed
- Alcohol-Free Mode is on by default.
- Speed-drinking rules inverted.
