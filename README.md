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
