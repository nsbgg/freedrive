# <img src="./public/icons/app-icon.svg" height="22px"> FreeDrive

Minimal driving-focused web app with:

- a large speed HUD
- an OpenStreetMap-based map
- speed-limit lookup via Overpass
- light, dark, device, and automatic appearance modes
- quick Spotify access

FreeDrive is built for phone-sized screens and works as a lightweight driving dashboard, not as full turn-by-turn navigation.

[🗺️ Live Demo](https://freedrive.noahsbeller.de/)

## 🧱 Stack

- Frontend: TypeScript, HTML, CSS, MapLibre GL JS
- Backend: Node.js, Express
- Data: OpenStreetMap tiles/styles and Overpass API

## 🗂️ Project Structure

- `public/` static assets
- `public/src/` frontend source
- `src/` backend source
- `src/app.ts` Express app, static hosting, `/api/overpass` proxy
- `src/server.ts` server entrypoint

## ✅ Requirements

- Node.js
- npm

## 🚀 Getting Started

Install dependencies:

```bash
npm install
```

Create `.env`:

```env
PORT=2001
NODE_ENV=development
LOG_FILE_PATH=/log/server.log
URL_LOG_FILE_PATH=/log/url.log
ALLOWED_ORIGIN_PATTERNS=^https://freedrive\.domain\.de$,^https://overpass\.domain\.de$,^http://localhost:\d+$,^https://localhost:\d+$,^http://127\.0\.0\.1:\d+$,^https://127\.0\.0\.1:\d+$
OVERPASS_PROXY_USER_AGENT=FreeDrive/1.0 (+https://freedrive.example.com)
```

Start development mode:

```bash
npm run live
```

Open `http://localhost:2001`.

## 🛠️ Scripts

- `npm run live` start frontend/backend watch mode and server
- `npm run build` build frontend and backend
- `npm start` build and start production server
- `npm run bf` build frontend only
- `npm run bb` build backend only
- `npm test` build and run tests

## ⚙️ Configuration

Client settings are stored in local storage under `freedrive.settings`.

Important fields:

- `language`
- `appearance`
- `preferredView`
- `overpassEndpoint`
- `overpassAccessClientId`
- `overpassAccessClientSecret`
- `speedWarningEnabled`
- `speedWarningOffsetKmh`

### 🌍 Overpass Proxy

Backend endpoint:

```text
POST /api/overpass
```

Request payload:

```json
{
  "endpoint": "https://your-overpass-host/api/interpreter",
  "query": "[out:json][timeout:5]; ...",
  "clientId": "optional",
  "clientSecret": "optional"
}
```

Forwarded auth headers:

- `CF-Access-Client-Id`
- `CF-Access-Client-Secret`

Environment variables:

- `ALLOWED_ORIGIN_PATTERNS`: comma-separated regex list for browser origins allowed to call `/api/overpass`
- `OVERPASS_PROXY_USER_AGENT`: upstream `User-Agent` sent to Overpass

## ☁️ Production

### Local speed-limit database

The app can serve locally imported OSM speed limits through `/api/speedlimits`.
Download the Germany extract from [Geofabrik](https://download.geofabrik.de/europe/germany.html),
then import the PBF directly with the Node.js importer:

```bash
npm run import:speedlimits -- germany-latest.osm.pbf
```

The importer stores only ways with a `maxspeed` value in the SQLite
`data/freedrive.sqlite` database. Account secrets and settings are encrypted
at the application layer. The frontend uses the local endpoint first
and does not contact an external Overpass service when no custom endpoint is
configured. If a user enters a custom Overpass endpoint in the settings, that
endpoint is used instead of the local import. Refresh the extract periodically
because OSM data changes over time.

The map requests a speed limit immediately after the first real GPS position is
available. It only requests another result after the position has moved at
least 25 metres and the fetch interval has elapsed: 10 seconds for signed-out
users and 1 second for signed-in users. The local endpoint is also used for
the initial map position before the first GPS fix.

For development, use the smaller Rheinland-Pfalz extract:

Download: [rheinland-pfalz-latest.osm.pbf](https://download.geofabrik.de/europe/germany/rheinland-pfalz.html)

```bash
npm run import:speedlimits -- rheinland-pfalz-latest.osm.pbf
```

For production, use `germany-latest.osm.pbf` and import it into the same
database. Do not import both datasets into the same database: the importer
replaces the current speed-limit dataset atomically. GeoJSON remains supported
for compatibility.

To let the backend update the local dataset automatically, enable the daily
background job in `.env`:

```env
SPEEDLIMIT_AUTO_UPDATE=true
SPEEDLIMIT_UPDATE_INTERVAL_HOURS=24
```

Without `SPEEDLIMIT_PBF_URL`, development uses Rheinland-Pfalz and production
uses Germany. Use a direct `.osm.pbf` URL when overriding it, for example
`https://download.geofabrik.de/europe/germany-latest.osm.pbf`. The download is
written to a temporary file and the existing
database remains active if downloading or importing fails. The first update is
started in the background after the server starts.

Recommended setup:

1. run FreeDrive privately on your server
2. publish it through Cloudflare Tunnel
3. run Overpass on separate infrastructure
4. secure Overpass with Cloudflare Access
5. use a service token in FreeDrive for Overpass requests

The backend listens on `PORT=2001` by default.

If you host FreeDrive on your own domain, update `ALLOWED_ORIGIN_PATTERNS` in `.env`.

## 🗺️ Own Overpass Backend

Expected endpoint format:

```text
https://your-overpass-host/api/interpreter
```

Recommended setup:

1. run Overpass privately
2. publish it via Cloudflare Tunnel
3. protect it with Cloudflare Access
4. create a service token
5. configure endpoint, client ID, and client secret in FreeDrive

Notes:

- Overpass is much heavier than the FreeDrive web app.
- Regional extracts are a better starting point than a full planet import.
- SSD-backed storage is strongly recommended.

## ⏭️ Next steps

- User accounts with persistent data storage
- Opt-in driving history
- Session summaries (distance, time, speed)
- Group mode
  - Shared drives: invite friends to join a driving session
  - Live map: see participants’ locations, speeds, and approximate distance from you
  - Live status: share your current status with friends, such as taking a break, refueling, enjoying some shenanigans, or warning others of danger
- Full Spotify integration
- Offline maps

## 📷 Picture

<img src="./img/app.png">
