# Huckbourne

A 3D browser game set in the real Holybourne and Alton, Hampshire. Ride the lanes, throw flying discs, race up real hills and play five-a-side ultimate on the cricket ground.

| Mode | What you do |
| --- | --- |
| Delivery round | Ride the village and land discs in customers' hands before the clock runs out |
| Road races | Brockham Hill climb, village loop, station to the White Hart, grand tour. Three rivals, plus the ghost of your best run |
| Ultimate match | Five-a-side against Alton, first to three |
| Free ride | Find 16 golden discs at local landmarks. The dog fetches |

## Controls

W pedal, A and D steer, S brake, Shift sprint, hold Space (or the left mouse button) to aim and let go to throw, Q and E bend the throw, right-drag to look around, M map, C camera, B bell, P pause, R restart. Gamepads and touch screens work too.

## Run it

No bundler. `python3 -m http.server` in this folder is enough for everything except the leaderboards. For those, `npx wrangler dev` after `npm run build`.

## Put it on Cloudflare (free plan)

`worker.js` serves the game, stores the leaderboards and lets riders see each other. It uses one SQLite-backed Durable Object, which the Workers free plan includes. Past the free daily limits, requests fail rather than cost money, as long as the account is on the free plan.

**With wrangler:** `npm run build && npx wrangler deploy`

**Through the API, with no build:** upload `worker.js` as the module script `huckbourne`, with

- compatibility date `2026-12-01`
- a plain-text binding `SOURCE` = `https://raw.githubusercontent.com/animo46/fun/<commit sha>`
- a Durable Object binding `VILLAGE` to class `Village`
- migration tag `v1` with `new_sqlite_classes: ["Village"]`

then turn on its workers.dev address. With no static assets attached, the Worker serves the files from that commit. Check `/api/health`, `/`, and `/data/terrain.json`.

## How it is made

- `build/` turns raw map data into `data/`. Run `fetch_overture.py`, `fetch_extra_buildings.py` and `fetch_elevation.py`, then `prep.py RAW_DIR ../data`.
- `js/world.js` builds the village, `js/disc.js` flies the disc, `js/bike.js` rides the bike, and each mode has its own file.
- Disc flight uses lift, drag and pitching moment in the form measured by Sarah Hummel (UC Davis, 2003), with the coefficients rounded.

Approximate: wall colours, windows, roof materials, some building heights, garden trees and parked cars. OpenStreetMap has few houses mapped in Holybourne itself, so most of those footprints come from Microsoft's building data. North-west of the village the detailed LiDAR runs out and a coarser height model takes over.

## Credits

Map data © OpenStreetMap contributors and Microsoft, under the ODbL, via Overture Maps and VIDA. Terrain tiles by Mapzen on AWS, including Environment Agency LiDAR © Crown copyright. three.js is MIT licensed. The people, teams and deliveries are made up.
