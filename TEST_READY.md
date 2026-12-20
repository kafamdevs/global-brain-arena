# E2E Test Suite Ready — NationIQ (Global Brain Arena)

## Status
**READY** — 19 opaque-box Playwright E2E tests across Tiers 1–4 implemented, audited (`CLEAN`), and verified (`19/19 passed` in Reviewer 1's full run against `http://localhost:3000`).

## Exact Test Runner Command
Ensure the Next.js server is running on `http://localhost:3000` (for Final Milestone verification, `npm run build && npm run start` on port 3000 is recommended to avoid `next dev` HMR chunk races), then run:
```bash
python3 tests/e2e/run_e2e.py --base-url http://localhost:3000
```
To run a single tier (`1`, `2`, `3`, or `4`):
```bash
python3 tests/e2e/run_e2e.py --tier 1 --base-url http://localhost:3000
```

## Coverage Summary (19 Tests Across 4 Tiers)

### Tier 1 — Core Feature Coverage (`tests/e2e/test_tier1_features.py`, 8 tests)
1. `test_homepage_arena_map_dossier_and_elo_toggle` — Live Rivalry Ticker, 6 category buttons, WorldMap SVG country click → Country Dossier (`Challenge <Country>`), Fair Weighted Elo vs Raw Elo toggle, World Country Standings table.
2. `test_duel_play_stranger_5_rounds_and_share_card` — 5-round 1v1 duel (`Play a Stranger`), post-round feedback, summary screen, `Share Passport Card` modal.
3. `test_duel_category_geopin_and_logic_formats` — Category selection (`Geo-Pin`, `Logic & IQ`) and format-specific UI (`geopin` SVG + `Lock In Pin`, `logic` options).
4. `test_play_a_friend_clipboard_and_duel_launch` — `Play a Friend` clipboard URL (`challenge=`) and DuelArena launch.
5. `test_daily_challenge_5_steps_explanation_and_share_grid` — `/daily` 5-challenge flow, non-empty explanations, `X / 5` grid, `Review Answers & Explanations`, `Practice Replay`, `Share Daily Grid` modal.
6. `test_party_lobby_room_invite_category_and_launch` — `/party` `ARENA-XXX` room code, `Copy Invite Link`, category `<select>`, `Start Party Match` launching DuelArena.
7. `test_profile_passport_radar_stamps_and_edit_name` — `/profile` name edit & save, Personal Elo / Win Rate / Best Streak, 6-axis `RadarChart` SVG, Passport Stamps, Recent Duels.
8. `test_auth_ui_resilience_no_login_wall` — Resilient to both pre-Firebase (`localStorage`) and post-Firebase UI (optional Sign-In button, no login wall).

### Tier 2 — Boundary & Corner Cases (`tests/e2e/test_tier2_boundaries.py`, 7 tests)
1. `test_geopin_out_of_bounds_click_graceful` — Out-of-bounds SVG click keeps `Lock In Pin` disabled and shows oval feedback; subsequent center click enables `Lock In Pin`.
2. `test_guess_slider_min_and_max_extremes` — Slider `min` and `max` extremes on `guess` lock cleanly with feedback.
3. `test_duel_timeout_auto_lock` — Waiting out round timer triggers `Time up!` / `0s` auto-lock and shows `Next Round`.
4. `test_profile_name_empty_whitespace_and_special_chars` — Whitespace-only save retains non-empty name; special-character name (`Dr. Brain-99! ★`) saves cleanly.
5. `test_zero_match_search_standings_and_dossier` — `ZZZZZZ` search in World Country Standings and Country Dossier H2H filter produces 0 matches without crashing.
6. `test_url_params_room_and_challenge` — `/party?room=CUSTOM-999` renders `Room CUSTOM-999`; `/?challenge=JP` launches DuelArena.
7. `test_reload_persistence_daily_and_profile` — Reloading `/daily` and `/profile` preserves completed daily grid and edited profile name.

### Tier 3 — Cross-Feature Combinations (`tests/e2e/test_tier3_cross_feature.py`, 3 tests)
1. `test_daily_updates_profile_stats_and_radar` — Completing `/daily` updates `/profile` stats and `Daily Challenger` stamp.
2. `test_duel_updates_profile_and_world_standings` — Completing 5-round duel updates `/profile` `Recent Duels (1)` and increments `YOU` country `GAMES` on `/`.
3. `test_navbar_country_switch_propagates_to_home_and_profile` — Switching country in `Navbar` propagates to `/` (`Play a Stranger` flag & `YOU` badge) and `/profile`.

### Tier 4 — Real-World Player Journeys (`tests/e2e/test_tier4_journeys.py`, 1 test)
1. `test_full_player_journey_country_daily_duel_profile_party` — End-to-end journey: pick country in Navbar → complete `/daily` → play 1v1 category duel on `/` → inspect `/profile` & `ShareCardModal` → visit `/party` and launch party match.

## Files Created
- `TEST_INFRA.md`
- `TEST_READY.md`
- `tests/e2e/run_e2e.py`
- `tests/e2e/helpers.py`
- `tests/e2e/test_tier1_features.py`
- `tests/e2e/test_tier2_boundaries.py`
- `tests/e2e/test_tier3_cross_feature.py`
- `tests/e2e/test_tier4_journeys.py`
