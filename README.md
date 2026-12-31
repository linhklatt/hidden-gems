# Hidden Gems · The Local Guide

**Independent portfolio redesign by Linh Klatt** · Software Engineering

Hidden Gems makes discovering San Diego-area destinations feel like opening an illustrated travel guide. Browse a small curated collection, filter by interest, explore approximate pins and save your own local favorites without creating an account.

![Hidden Gems desktop preview: illustrated San Diego travel guide](docs/desktop-preview.jpg)

## Features

- Eight curated places across food, coast, outdoor activities and culture.
- Search and category filters, linked to the map and destination details.
- Interactive Leaflet map with an original illustrated regional overview; optional OpenStreetMap street tiles.
- Saved places and the ability to create or delete personal gems locally. No submissions are published.
- Optional coordinates for local gems; entries without coordinates are not placed on the map.
- Responsive layout, keyboard-operable controls, explicit empty/error states, and custom SVG artwork.
- No Google Maps credentials, live reviews, server or login required.

## Run locally

```bash
git clone https://github.com/linhklatt/hidden-gems.git
cd hidden-gems
python3 -m http.server 8080
```

Open [http://localhost:8080](http://localhost:8080). The illustrated map and collection work without third-party requests. Select **Street map** to load live map tiles; if they are unavailable the app reverts to the illustrated overview.

## Architecture

```text
index.html             Semantic interface and original project credits
assets/css/style.css  Responsive design system
assets/js/places.mjs  Curated data, filter functions, validation and storage
assets/js/app.mjs     DOM rendering, map lifecycle and personal collection
assets/art/           Original illustrative SVG artwork and schematic map
assets/vendor/        Leaflet 1.9.4 distribution and BSD-2-Clause license
tests/                Network-independent unit tests
docs/                 Desktop and mobile screenshots
```

The application uses browser-native JavaScript modules and Leaflet. Data and UI logic are separated, user-supplied notes are rendered as text rather than HTML, and stored entries are validated before display. The local-only collection uses localStorage, with a graceful session-only fallback if storage is unavailable. No personal information is requested, but do not enter private addresses or sensitive notes in a shared browser.

The default guide is a schematic illustration with approximate coordinates, not a street map or a navigation tool. Optional street tiles are provided by [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). The app requests only visible tiles after the visitor opts in; it does not prefetch tiles or use the public Nominatim API. No external API is used for recommendations, ratings, reviews, availability, or bookings.

## Curated sample sources

Place names, described attributes and public addresses were checked against the following official sources, accessed December 30, 2026:

| Place | Source |
| --- | --- |
| Swami's Beach | [City of Encinitas beaches](https://www.encinitasca.gov/government/departments/parks-recreation-cultural-arts/parks-beaches-trails/beaches) |
| Liberty Public Market | [Market website](https://libertypublicmarketsd.com/) |
| Morley Field Disc Golf | [Course website](https://www.morleyfield.com/) |
| Campfire | [Restaurant website](https://www.thisiscampfire.com/about) |
| Pizzeria Luigi | [Locations](https://pizzerialuigi.com/locations) |
| Japanese Friendship Garden | [Garden visit information](https://www.niwa.org/visit) |
| Mission Bay Park | [City of San Diego](https://www.sandiego.gov/park-and-recreation/parks/regional/missionbay) |
| Torrey Pines Gliderport | [City of San Diego](https://www.sandiego.gov/planning/programs/parkplanning/tpcitypark) |

Map pins are approximate, not verified entrance coordinates. Check official pages for exact directions, hours, reservations and current access before visiting. All illustrations are conceptual, not photographs of the listed places.

## Testing

With Node.js 20 or newer:

```bash
node --test tests/places.test.mjs
```

Tests cover fixture integrity, search and combined filters, bookmark toggling, coordinate validation, and malformed or unavailable storage. Browser checks exercise the complete workflow at 1440px, 768px and 390px, including safe rendering of personal notes, map marker filtering, persistence, fallback when street tiles fail, and the credits route.

[Mobile preview](docs/mobile-preview.jpg)

## Project evolution and credits

Hidden Gems began as a November 2022 team coding project. The [original team repository](https://github.com/eddygoto/Project-1-Travel-Site) is credited to **Afshin Mostofi, Eddy Goto, Ryan Fernandez, and Linh Klatt**. Linh contributed page layouts, CSS, and pull-request collaboration. This fork preserves the original contribution history.

The current version is Linh's independent, AI-assisted portfolio redesign. It replaces the old shared Google Maps integration and the former team profile pages with a distinct interface, curated fixtures, local bookmarks, and a key-free map. The old portraits and screenshots are no longer part of the current working tree. The upstream remains unchanged.

The original repository has no explicit project-wide license. Its GitHub history is retained in this fork; the project is not relicensed by this revision. Leaflet is distributed under its own license in [assets/vendor/LEAFLET-LICENSE.txt](assets/vendor/LEAFLET-LICENSE.txt). The old Google Maps key may still exist in historic commits; the original key owner should rotate or revoke it. The current code does not use it.
