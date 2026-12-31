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
- Guest exploration without an account, and real local signup/sign-in/sign-out when served by the Node.js account server. Private saved collections persist in SQLite and remain separate from guest bookmarks and other accounts. Email verification is required before login; password recovery uses a one-time email link. No Google Maps credentials or live reviews are required.

## Run locally (with real accounts)

Use Node.js **24 or newer**; no external package installation is required.

```bash
git clone -b portfolio-refresh https://github.com/linhklatt/hidden-gems.git
cd hidden-gems
npm start
```

Open [http://localhost:3000](http://localhost:3000). Select **Sign in → Create account**, choose a display name, email and a password of at least 12 characters, then verify the email before signing in. In local development, verification/recovery messages are delivered to private JSON files in `.data/mail-outbox/` (not an actual inbox). Open the link from that file and confirm your signup password to verify. Use **Forgot password?** to request a reset link and choose a new password. Save a place, sign out, then sign back in to retrieve your account collection. Guest favorites stay in the current browser. Account data stays in the server's private `.data/hidden-gems.sqlite` file (ignored by Git); do not upload the database or serve the full checkout through a generic static HTTP server.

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

Email verification and recovery:

- Signup never logs a user in before verifying their email. Verification links expire after 24 hours and require confirmation of the password chosen at signup, preventing accidental activation of a stranger's account.
- Password reset links expire after 30 minutes, can be used once, and revoke the account's existing sessions. Reset completion proves control of the mailbox; it does not automatically sign the user in.
- Both flows use random 256-bit tokens, store only token hashes, remove fragments from the address bar, and use a dedicated no-referrer account-security page. Recovery and resend requests give the same response for existing and nonexistent accounts.
- A persisted per-account resend cooldown and a daily 90-message cap, plus per-IP/email limits and a bounded delivery queue, limit abuse. Existing local accounts retain their collections but must verify; their old sessions are revoked.
- The default development file outbox is for local testing only; messages contain sensitive one-time links and are not served or committed. Delete old outbox files once finished. The production server refuses to start with the development mailer, requires a canonical HTTPS origin, and uses Resend's server-side API.

[Email verification](docs/verify-email.jpg) · [Verification success](docs/email-verified.jpg) · [Mobile password recovery](docs/password-reset.jpg)

## Secure hosting preparation (not deployed)

The repository includes **render.yaml**, a manual-deployment template for a paid Render web service with a persistent SQLite disk. [Render web services](https://render.com/docs/web-services) terminate HTTPS and provide managed TLS certificates. [Persistent disks](https://render.com/docs/disks) are required to keep accounts across restarts. [Pricing](https://render.com/pricing) shows a $7/month Starter service and $0.25/month for a 1 GB disk (about $7.25/month before tax or other usage as of December 30, 2026). Resend's [free transactional tier](https://resend.com/pricing) allows 3,000 messages/month and 100/day; sending to general recipients requires a [verified sending domain](https://resend.com/docs/dashboard/domains/introduction). A domain, if you do not already own one, may cost extra.

After choosing a host and approving any charges:

1. Create or connect your Render and Resend accounts; verify a sending domain you own by adding the required DNS records in your domain registrar. Turn off email click/open tracking for account-security links and configure SPF, DKIM and DMARC.
2. Create a sender such as `accounts@your-verified-domain`, and a Resend **sending-only** API key for that domain. Keep secrets in the host dashboard; never paste keys in GitHub or chat. Populate `RESEND_API_KEY` and `EMAIL_FROM` there.
3. Review the paid Blueprint on the **portfolio-refresh** draft branch and apply it only when ready to deploy. The template disables automatic deployments, binds to Render's port, sets the persistent disk path and uses the platform's canonical HTTPS URL. If a custom domain is used, set `APP_ORIGIN` to its exact HTTPS origin.
4. Verify `/healthz` and HTTPS, then create a disposable test account using an address you control. Verify mailbox delivery, login, reset links, expiry and database persistence across redeploys before inviting people. Back up the database, configure log redaction and rate limiting at the trusted edge, and arrange a security review, privacy policy, account deletion process and monitoring. The local SQLite single-instance service is a portfolio prototype, not a certified production identity platform.

No live hosting or outgoing provider mail has been configured by this branch. Local tests exercise the account flow, file outbox, and mocked provider request.

## Testing

With Node.js 24 or newer:

```bash
npm test
```

Tests cover full national coverage, fixture integrity, search and combined region/state/category filters, bookmark toggling, coordinate validation, and malformed or unavailable storage. Browser checks exercise the complete workflow at 1440px, 768px and 390px, including national state counts, pagination, state/region filtering, Rhode Island and Hawaii results, safe rendering of personal notes, bookmark persistence, map marker filtering, fallback when street tiles fail, and the credits route. The account integration tests cover signup, duplicate identifiers, login failures, rate limiting, scrypt verification, signed-out API access, origin protection, revocation and expiry, verification gating, single-use recovery, generic account responses, persistent SQLite collections, cross-account isolation, stale-session rejection and safe static serving. Headless browser checks additionally exercise creating two synthetic accounts, verifying email, recovery, personal gems, logout/login, guest-account separation, reload and mobile layout.

[Mobile preview](docs/mobile-preview.jpg) · [Hawaii state filter](docs/hawaii-preview.jpg)

## Project evolution and credits

Hidden Gems began as a November 2022 team coding project. The [original team repository](https://github.com/eddygoto/Project-1-Travel-Site) is credited to **Afshin Mostofi, Eddy Goto, Ryan Fernandez, and Linh Klatt**. Linh contributed page layouts, CSS, and pull-request collaboration. This fork preserves the original contribution history.

The current version is Linh's independent, AI-assisted portfolio redesign. It replaces the old shared Google Maps integration and the former team profile pages with a distinct interface, nationwide destinations, local bookmarks, and a key-free map. The old portraits and screenshots are no longer part of the current working tree. The upstream remains unchanged.

The original repository has no explicit project-wide license. Its GitHub history is retained in this fork; the project is not relicensed by this revision. Leaflet is distributed under its own license in [assets/vendor/LEAFLET-LICENSE.txt](assets/vendor/LEAFLET-LICENSE.txt). The old Google Maps key may still exist in historic commits; the original key owner should rotate or revoke it. The current code does not use it.
