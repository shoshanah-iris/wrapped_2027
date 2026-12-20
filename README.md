# Wrapped 2027

Personal listening analytics pipeline and interactive Wrapped-style slide deck built with Python, SQLite, HTML, CSS, and Canvas.

## Project Structure

- `sync_scrobbles.py` — Syncs scrobbles into `scrobbles_2027.db` and writes monthly CSV backups to `backups/`.
- `wrapped_2027.py` — Aggregates listening stats, streaks, peak hour, and monthly counts into `summary.json`.
- `fetch_art.py` — Downloads and caches album/artist artwork into `art_cache/`.
- `logrotate.conf` — Log rotation config for `sync.log`.
- `index.html` — 7-slide deck markup (Overview, Top Artists, Top Tracks, Top Albums, Listening Habits, Monthly Trend, Share Card).
- `styles.css` — Theme variables, glassmorphism cards, charts, and share-card styles.
- `js/render.js` — Renders stats, ranked lists, listening habits, and monthly charts from `summary.json`.
- `js/share.js` — Share Card preview toggle (Recap Card / My Top Genres) and 1080×1350 PNG export via HTML5 Canvas.
- `js/deck.js` — Slide navigation, progress bar, keyboard shortcuts, and JSON loading.

## Quick Start

1. **Generate the summary JSON** (after syncing scrobbles and fetching art):
   ```bash
   python3 wrapped_2027.py --year 2027
