# Test Infrastructure — NationIQ (Global Brain Arena)

## 1. Runtime & Browser Environment
- **Target Application**: Next.js 15 App Router (`http://localhost:3000`)
- **Browser Automation**: Python Playwright `1.65.2` (`/opt/pyenv/shims/python3`)
- **Browser Binary**: `/usr/bin/google-chrome` (`Google Chrome 158.0.8127.36`, launched with `headless=True`)
  - Note: `~/.cache/ms-playwright` is not populated, so `executable_path="/usr/bin/google-chrome"` is **required**.
- **Context Permissions**: `permissions=["clipboard-read", "clipboard-write"]` must be granted on each Playwright `BrowserContext` so `"Play a Friend"`, `"Copy Invite Link"`, and `"ShareCardModal"` clipboard writes succeed in headless mode.
- **Zero Console/Page Errors**: Every test attaches `page.on("pageerror", ...)` and `page.on("console", ...)` listeners (filtering only known benign dev warnings if any) to catch uncaught runtime exceptions.

## 2. Test Suite Layout (`tests/e2e/`)
- `tests/e2e/run_e2e.py` — Unified CLI runner executing Tiers 1–4 with per-test isolation (fresh `BrowserContext` per test), clear pass/fail/skip reporting, and non-zero exit code on any failure.
- `tests/e2e/helpers.py` — Shared Playwright helpers (browser/context factory, console/pageerror collector, duel round solver for `trivia`/`logic`/`geopin`/`guess`, daily challenge solver, navigation & assertion utilities).
- `tests/e2e/test_tier1_features.py` — Tier 1: Core feature coverage across `/`, `/daily`, `/party`, `/profile`, `DuelArena` (all 4 formats), `WorldMap` & Country Dossier, Elo toggle, `RadarChart`, and optional Auth UI.
- `tests/e2e/test_tier2_boundaries.py` — Tier 2: Boundary & corner cases (out-of-bounds `geopin` clicks, `guess` slider min/max extremes, empty/special-char profile name, 0-match search, `?room=` and `?challenge=` URL params, reload persistence).
- `tests/e2e/test_tier3_cross_feature.py` — Tier 3: Cross-feature state propagation (`/daily` → `/profile`, 1v1 duel → `/profile` & `/`, `Navbar` country switch → `/` & `/profile`).
- `tests/e2e/test_tier4_journeys.py` — Tier 4: End-to-end multi-page player journeys combining country selection, Daily, Category Duel, Brain Passport, Share Card, and Party Lobby.

## 3. Running the E2E Suite
Ensure the Next.js server is running on `http://localhost:3000` (e.g., `npm run dev` or `npm run start`), then run:
```bash
python3 tests/e2e/run_e2e.py
```
Optional flags:
- `python3 tests/e2e/run_e2e.py --tier 1` (run a specific tier `1|2|3|4`)
- `python3 tests/e2e/run_e2e.py --base-url http://localhost:3000`

## 4. Design & Resilience Principles
- **Opaque-Box**: Tests interact strictly through rendered UI (visible text, ARIA roles, SVG elements, form inputs, URLs) and never import `src/` modules.
- **Pre-Firebase & Post-Firebase Resilient**: Tests do not assume a mandatory login wall; they verify guest/localStorage play works immediately and gracefully check optional Auth/Sign-In UI when present.
- **Fresh Context Per Test**: Each test uses a clean `BrowserContext` (clean `localStorage` and cookies) to prevent cross-test state contamination.
