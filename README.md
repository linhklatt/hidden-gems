# Hidden Gems · The Local Guide

**Independent portfolio redesign by Linh Klatt** · Software Engineering

Hidden Gems makes discovering destinations across the United States feel like opening an illustrated travel guide. Browse 444 entries across all 50 states and Washington, D.C., filter by state, region and interest, explore approximate pins and save your own local favorites without creating an account.

![Hidden Gems desktop preview: nationwide U.S. travel guide](docs/desktop-preview.jpg)

## Features

- 444 entries: 428 National Park Service site/centroid records and 16 curated local places across all 50 states and D.C.
- Search, region, state and category filters, linked to the map and destination details.
- Interactive Leaflet map with a simplified U.S. Census boundary overview, clickable state groups, individual pins and optional OpenStreetMap street tiles.
- Saved places and the ability to create or delete personal gems locally. No submissions are published.
- Choose a state for each local gem; optional approximate coordinates; entries without coordinates are not placed on the map.
- Responsive layout, keyboard-operable controls, explicit empty/error states, and custom SVG artwork.
- Guest exploration without an account, and real local signup/sign-in/sign-out when served by the Node.js account server. Private saved collections persist in SQLite and remain separate from guest bookmarks and other accounts. No Google Maps credentials or live reviews are required.

## Run locally (with real accounts)

Use Node.js **24 or newer**; no external package installation is required.

```bash
git clone -b portfolio-refresh https://github.com/linhklatt/hidden-gems.git
cd hidden-gems
npm start
```

Open [http://localhost:3000](http://localhost:3000). Select **Sign in → Create account**, choose a display name, email identifier and a password of at least 12 characters. Save a place, sign out, then sign back in to retrieve your account's collection. Guest favorites stay in the current browser. Account data stays in the server's private `.data/hidden-gems.sqlite` file (ignored by Git); do not upload the database or serve the full checkout through a generic static HTTP server.

The static guest preview is still supported by hosting only the public HTML and `assets/` files. Password fields stay disabled there; a static GitHub Pages site cannot run the account server.

[Sign-in screen](docs/sign-in.jpg) · [Create account screen](docs/create-account.jpg) · [Sample signed-in collection](docs/signed-in-collection.jpg) (all examples use fictional test data).

 The nationwide map and collection work without third-party requests. Select **Street map** to load live map tiles; if they are unavailable the app reverts to the local U.S. overview.

## Architecture

```text
index.html             Semantic interface and original project credits
assets/css/style.css  Responsive design system
assets/js/places.mjs  Local data, filter functions, validation and storage
assets/js/national-places.mjs NPS centroid-derived entries and state metadata
assets/js/us-geography.mjs Simplified U.S. Census state boundaries
assets/js/app.mjs     DOM rendering, map lifecycle and account/guest collection
assets/js/account.mjs Same-origin authenticated API client
server/               Node.js HTTP server, SQLite data store and security helpers
assets/art/           Original illustrative SVG artwork
assets/vendor/        Leaflet 1.9.4 distribution and BSD-2-Clause license
tests/                Network-independent unit tests
docs/                 Desktop and mobile screenshots
```

The application uses browser-native JavaScript modules and Leaflet. Data and UI logic are separated, user-supplied notes are rendered as text rather than HTML, and stored entries are validated before display. Guest collections use localStorage, with a graceful session-only fallback if storage is unavailable. Signed-in collections are persisted in SQLite, scoped exclusively to the authenticated account. Account emails are private identifiers; do not enter sensitive notes or private addresses.

The default guide uses simplified geographic boundary polygons with approximate place coordinates, not a street map or navigation tool. The continental overview groups states when many destinations match; use the state selector to see individual locations, including Alaska and Hawaii. Optional street tiles are provided by [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). The app requests only visible tiles after the visitor opts in; it does not prefetch tiles or use the public Nominatim API. No external API is used for recommendations, ratings, reviews, availability, or bookings.

## Nationwide data sources

- [Administrative Boundaries Centroids of National Park System Units](https://catalog.data.gov/dataset/administrative-boundaries-centroids-of-national-park-system-units), published by the National Park Service / Department of the Interior, dataset dated October 9, 2026. Transformed to WGS84 and filtered to the 50 states and Washington, D.C.; 428 records retained. Park names, designations and coordinates are from the source. Broad category tags derive from the official designation. Official park links use the NPS unit code (e.g., `https://www.nps.gov/acad/`), and access should be confirmed before visiting.
- [us-atlas](https://github.com/topojson/us-atlas), U.S. Census cartographic boundary data, simplified locally for the interactive state map. [Data package license](assets/vendor/US-ATLAS-LICENSE.txt).
- U.S. Census-style regions (Northeast, Midwest, South, West) help users narrow the collection. The national park records represent park boundary center points, not verified entrances, directions, current hours or accessibility.

### Refresh the nationwide fixture

Download the NPS geodatabase from the catalog above and extract it, then use GDAL's `ogr2ogr -f GeoJSON -t_srs EPSG:4326 centroids.json "Administrative Boundary Centroids.gdb"`. Convert us-atlas' WGS84 `states-10m.json` TopoJSON with topojson-client's `feature(topology, topology.objects.states)`, then simplify the resulting GeoJSON with `ogr2ogr -f GeoJSON -simplify 0.02 states-simple.json states.json`. Generate the local datasets with:

```bash
python3 scripts/build-national-data.py --centroids centroids.json --states states-simple.json --version YYYY-MM-DD
node --test tests/places.test.mjs
```

The interface never queries those data sources at runtime; the checked-in snapshots power national search and the state map offline.

## Curated local sources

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
| Pike Place Market | [Visitor FAQ](https://www.pikeplacemarket.org/about-pike-place-market/market-visitor-faq/) |
| Denver Central Market | [Market website](https://www.denvercentralmarket.com/) |
| Chelsea Market | [Visit](https://www.chelseamarket.com/visit) |
| Boston Public Market | [Visit](https://bostonpublicmarket.org/visit/) |
| Chicago French Market | [About](https://frenchmarketchicago.com/about/) |
| Milwaukee Public Market | [About](https://milwaukeepublicmarket.org/about-us/about-us) |
| French Market, New Orleans | [Visitor information](https://www.frenchmarket.org/visitor-info/) |
| Nashville Farmers' Market | [Hours and directions](https://www.nashvillefarmersmarket.org/hours-and-directions) |

Map pins are approximate, not verified entrance coordinates. Check official pages for exact directions, hours, reservations and current access before visiting. All illustrations are conceptual, not photographs of the listed places.

## Account architecture and safety boundaries

- Passwords use [scrypt](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) with unique random salts (N=32768, r=8, p=3); verification uses constant-time comparison. Passwords are never stored as plaintext.
- Random 256-bit opaque session tokens are stored as SHA-256 hashes in SQLite. HttpOnly, SameSite=Strict cookies expire after seven days, are rotated on successful authentication, and are revoked on sign-out. Secure cookies and an exact HTTPS origin are required in production mode.
- Prepared SQL, unique email identifiers, same-origin JSON writes, request size limits, in-memory rate limits, and schema validation protect the local service. Every collection query is scoped to the server-verified account; version checks prevent overwriting changes from another tab. Stale account IDs cannot write to a different user's new session.
- Account and guest collections are deliberately separate. The static guest build never enables the email/password form. Local API responses are not cached, and the server allowlists public assets instead of serving the repository root.

This is a locally tested account prototype, **not a production identity service**. It does not verify email ownership, send reset emails, support MFA, or implement persistent distributed throttling. Before a public account launch, configure managed HTTPS hosting, durable restricted database storage and backups, email verification/password reset, abuse prevention at the proxy, privacy policy, and an independent security review. Do not accept real customer credentials until those requirements are addressed. Production mode expects an HTTPS `APP_ORIGIN`, a trusted TLS-terminating proxy, and a restricted `DB_PATH` outside public assets; the internal Node server is not itself a TLS endpoint.

## Testing

With Node.js 24 or newer:

```bash
npm test
```

Tests cover full national coverage, fixture integrity, search and combined region/state/category filters, bookmark toggling, coordinate validation, and malformed or unavailable storage. Browser checks exercise the complete workflow at 1440px, 768px and 390px, including national state counts, pagination, state/region filtering, Rhode Island and Hawaii results, safe rendering of personal notes, bookmark persistence, map marker filtering, fallback when street tiles fail, and the credits route. The account integration tests cover signup, duplicate identifiers, login failures, rate limiting, scrypt verification, signed-out API access, origin protection, revocation and expiry, persistent SQLite collections, cross-account isolation, stale-session rejection and safe static serving. Headless browser checks additionally exercise creating two synthetic accounts, personal gems, logout/login, guest-account separation, reload and mobile layout.

[Mobile preview](docs/mobile-preview.jpg) · [Hawaii state filter](docs/hawaii-preview.jpg)

## Project evolution and credits

Hidden Gems began as a November 2022 team coding project. The [original team repository](https://github.com/eddygoto/Project-1-Travel-Site) is credited to **Afshin Mostofi, Eddy Goto, Ryan Fernandez, and Linh Klatt**. Linh contributed page layouts, CSS, and pull-request collaboration. This fork preserves the original contribution history.

The current version is Linh's independent, AI-assisted portfolio redesign. It replaces the old shared Google Maps integration and the former team profile pages with a distinct interface, nationwide destinations, local bookmarks, and a key-free map. The old portraits and screenshots are no longer part of the current working tree. The upstream remains unchanged.

The original repository has no explicit project-wide license. Its GitHub history is retained in this fork; the project is not relicensed by this revision. Leaflet is distributed under its own license in [assets/vendor/LEAFLET-LICENSE.txt](assets/vendor/LEAFLET-LICENSE.txt). The old Google Maps key may still exist in historic commits; the original key owner should rotate or revoke it. The current code does not use it.
