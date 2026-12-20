# Project: NationIQ — Global Brain Arena

## Architecture
- **Framework**: Next.js 15 App Router (`next@^15.1.0`, `react@^19.0.0`), TypeScript 5.7, Tailwind CSS v4, `d3-geo` + `topojson-client` + `world-atlas` (`110m`).
- **Pages**:
  - `/` (`src/app/page.tsx`): Arena homepage with Live Rivalry Ticker, 6 category modes, 1v1 Duel launchers (`Play a Stranger`, `Play a Friend`), Interactive `WorldMap`, Country Dossier + H2H rivalries, searchable World Country Standings (Bayesian Weighted Elo vs Raw Elo).
  - `/daily` (`src/app/daily/page.tsx`): Daily Global Challenge (5 deterministic challenges from `YYYY-MM-DD` seed across `trivia`, `logic`, `geopin`, `guess`), stat/streak/radar updates, review/practice mode, shareable emoji grid.
  - `/party` (`src/app/party/page.tsx`): Party & Streamer Lobby with room code (`?room=`), invite link, category selector, Firestore-backed or local lobby state, and `DuelArena` launcher.
  - `/profile` (`src/app/profile/page.tsx`): Personal Brain Passport with editable display name, Elo/Win Rate/Best Streak, 6-axis `RadarChart`, passport stamp badges, and recent duels.
- **Core Components & Libs**:
  - `src/components/DuelArena.tsx`: 5-round timed 1v1 duel engine (`trivia`, `logic`, `geopin`, `guess`).
  - `src/components/WorldMap.tsx`: `d3-geo` Natural Earth SVG map supporting country selection and `pinMode`.
  - `src/components/Navbar.tsx`: Sticky header, route links, country picker, auth status / Google Sign-In button, Elo badge.
  - `src/components/FirebaseProvider.tsx` & `src/lib/firebase.ts`: Firebase Web SDK (`firebase/app`, `firebase/auth`, `firebase/firestore`) client initialization, `signInWithPopup` Google Auth, `127.0.0.1`→`localhost` & iframe fallback.
  - `src/lib/questions.ts`: `QUESTION_BANK` (≥5 per category), `getDuelQuestions()`, `getDailyChallengeQuestions()`, `haversineKm()`.
  - `src/lib/countries.ts`: `computeWeightedElo()`, `INITIAL_COUNTRIES`, `LIVE_TICKER_EVENTS`.
  - `src/lib/storage.ts`: Unified persistence (Firestore for signed-in users with one-time `localStorage` migration, plus `localStorage` for immediate unauthenticated play).

## Code Layout
- `src/app/` — Next.js App Router pages (`layout.tsx`, `page.tsx`, `daily/page.tsx`, `party/page.tsx`, `profile/page.tsx`, `globals.css`)
- `src/components/` — UI components (`DuelArena.tsx`, `WorldMap.tsx`, `Navbar.tsx`, `RadarChart.tsx`, `ShareCardModal.tsx`, `FirebaseProvider.tsx`)
- `src/lib/` — Domain logic & persistence (`types.ts`, `questions.ts`, `countries.ts`, `storage.ts`, `firebase.ts`)
- `tests/unit/` — Unit & integration tests (`bun test`)
- `tests/e2e/` — Opaque-box E2E tests (Python Playwright + `/usr/bin/google-chrome`)
- Root config: `package.json`, `tsconfig.json`, `next.config.ts`, `firestore.rules`, `firebase-blueprint.json`, `.gcloudignore`, `TEST_INFRA.md`, `TEST_READY.md`

## Feature Inventory
Every Survey feature is assigned a milestone (none unassigned):
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Question Bank & Category Filtering | ≥5 questions per category (`mixed`, `logic`, `geo`, `history`, `sports`, `math`), Fisher-Yates shuffle, clean explanations (`log-4` fixed) | M1 | explorer_survey_1 |
| 2 | 4-Format Duel Engine (`DuelArena.tsx`) | 5-round timed duel (`trivia`, `logic`, `geopin`, `guess`), post-round feedback, summary, `ShareCardModal` | M1 | explorer_survey_1, explorer_survey_3 |
| 3 | Daily Global Challenge (`/daily`) | 5 deterministic challenges, updates `categoryStats`/`elo`/`streak`/`gamesPlayed`/country stats, review/practice mode after completion, map-pin hint | M1 | explorer_survey_1 |
| 4 | Interactive `WorldMap` & `geopin` Handling | Graceful handling of out-of-bounds `projection.invert` clicks with user feedback/clamping; country hover/select | M1 | explorer_survey_1 |
| 5 | Storage, Profile & URL Params | Deep-merge `loadUserProfile`, `accuracy` & `h2h` updates in `recordMatchResult`, 0% baseline in `RadarChart`, `?challenge=` & `?room=` support | M1 | explorer_survey_1 |
| 6 | Firebase Auth & Firestore Integration | `firebase` SDK, Google Sign-In (`signInWithPopup`), `users/{uid}`, `countries/{code}`, `matches/{id}`, `daily/{dateStr}/entries/{uid}`, `partyRooms/{roomCode}`, `localStorage` migration, `firestore.rules` (≥4/5), GCP Starter Tier setup (or ToS gate report) | M2 | explorer_survey_2 |
| 7 | Unit & Integration Test Suite | `bun test` tests for `questions.ts`, `countries.ts`, `storage.ts`, and Firebase service layer | M3 | explorer_survey_3 |
| 8 | Opaque-Box E2E Test Suite | Playwright E2E suite (Tiers 1–4) covering `/`, `/daily`, `/party`, `/profile`, all 4 formats, and persistence | E2E Track | explorer_survey_3 |
| 9 | Final E2E Pass & Tier 5 Hardening | Pass 100% of Tiers 1–4 E2E tests + Tier 5 white-box adversarial coverage hardening | Final Milestone | Project Pattern |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Core Gameplay, Daily & Question Fixes | Fix `questions.ts`, `/daily`, `DuelArena.tsx`, `WorldMap.tsx`, `storage.ts`, `profile/page.tsx`, `party/page.tsx`, `page.tsx` | none | DONE (03ae4cbdd19bb2c0cec794228c9ccb77) |
| M2 | Firebase Auth, Firestore & GCP Setup | Install `firebase`, wire Auth + Firestore + `firestore.rules` + `firebase-blueprint.json`, provision GCP/Firebase (or surface ToS gate if unaccepted) | M1 | DONE (348817faebbaf0fcbca75534f704e2f3) |
| M3 | Unit & Integration Tests | `bun test` suite for domain logic, storage, and Firebase layer | M2 | DONE (4d875d3c3092c5f278e311f77d92f687) |
| E2E | E2E Testing Track | Opaque-box Playwright E2E suite (Tiers 1–4) + `TEST_INFRA.md` + `TEST_READY.md` | none | DONE (4a96b24d9897fbc9a3544d96cfda9955) |
| Final | Final Milestone (E2E Pass + Tier 5) | Pass 100% of Tiers 1–4 E2E tests + Tier 5 adversarial hardening | M3, E2E | DONE (9cc29e88646d0c8a9f7f506615028362) |

## Interface Contracts
### `src/lib/storage.ts` ↔ Pages/Components
- `loadUserProfile(): UserProfile` (deep-merged defaults)
- `saveUserProfile(profile: UserProfile): void`
- `recordMatchResult(params): { profile: UserProfile; countries: CountryStats[]; eloDelta: number }` (updates `elo`, `streak`, `bestStreak`, `gamesPlayed`, `wins`, `categoryStats`, `recentMatches`, `myCountry.rawElo`, `myCountry.games`, `myCountry.accuracy`, `myCountry.h2h`)
- `recordDailyResult(params): { profile: UserProfile; countries: CountryStats[] }` (updates `dailyHistory[dateStr]`, `categoryStats`, `gamesPlayed`, `elo`, `streak`, and `myCountry`)
- When signed in via `FirebaseProvider`, `storage.ts` / `firebase-sync.ts` syncs `users/{uid}`, `countries/{code}`, `matches/{id}`, and `daily/{dateStr}/entries/{uid}` to Firestore.
