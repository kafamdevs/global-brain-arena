import { INITIAL_COUNTRIES } from "./countries";
import { CategoryId, CountryStats, UserProfile } from "./types";

const PROFILE_KEY = "gba_user_profile_v1";
const COUNTRIES_KEY = "gba_countries_v1";

export const DEFAULT_PROFILE: UserProfile = {
  name: "Guest Challenger",
  countryCode: "IN",
  elo: 1500,
  streak: 0,
  bestStreak: 0,
  gamesPlayed: 0,
  wins: 0,
  badges: ["Rookie Challenger"],
  categoryStats: {
    trivia: { correct: 0, total: 0 },
    logic: { correct: 0, total: 0 },
    geo: { correct: 0, total: 0 },
    history: { correct: 0, total: 0 },
    sports: { correct: 0, total: 0 },
    math: { correct: 0, total: 0 },
  },
  dailyHistory: {},
  recentMatches: [],
};

function cloneDefaultProfile(): UserProfile {
  return {
    ...DEFAULT_PROFILE,
    badges: [...DEFAULT_PROFILE.badges],
    categoryStats: {
      trivia: { ...DEFAULT_PROFILE.categoryStats.trivia },
      logic: { ...DEFAULT_PROFILE.categoryStats.logic },
      geo: { ...DEFAULT_PROFILE.categoryStats.geo },
      history: { ...DEFAULT_PROFILE.categoryStats.history },
      sports: { ...DEFAULT_PROFILE.categoryStats.sports },
      math: { ...DEFAULT_PROFILE.categoryStats.math },
    },
    dailyHistory: {},
    recentMatches: [],
  };
}

function cloneCountries(list: CountryStats[]): CountryStats[] {
  return list.map((c) => ({
    ...c,
    h2h: Object.fromEntries(
      Object.entries(c.h2h || {}).map(([k, v]) => [k, { ...v }])
    ),
  }));
}

function finiteNonNeg(val: unknown, fallback: number): number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : fallback;
}

function normalizeCatStat(
  entry: unknown,
  fallback: { correct: number; total: number }
): { correct: number; total: number } {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return { ...fallback };
  }
  const e = entry as { correct?: unknown; total?: unknown };
  return {
    correct: finiteNonNeg(e.correct, fallback.correct),
    total: finiteNonNeg(e.total, fallback.total),
  };
}

export function normalizeUserProfile(
  parsed: Partial<UserProfile> | null | undefined
): UserProfile {
  const base = cloneDefaultProfile();
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return base;
  const rawCats =
    parsed.categoryStats &&
    typeof parsed.categoryStats === "object" &&
    !Array.isArray(parsed.categoryStats)
      ? parsed.categoryStats
      : ({} as Partial<UserProfile["categoryStats"]>);
  return {
    ...base,
    name: typeof parsed.name === "string" ? parsed.name : base.name,
    countryCode:
      typeof parsed.countryCode === "string" && parsed.countryCode.trim().length > 0
        ? parsed.countryCode
        : base.countryCode,
    elo: finiteNonNeg(parsed.elo, base.elo),
    streak: finiteNonNeg(parsed.streak, base.streak),
    bestStreak: finiteNonNeg(parsed.bestStreak, base.bestStreak),
    gamesPlayed: finiteNonNeg(parsed.gamesPlayed, base.gamesPlayed),
    wins: finiteNonNeg(parsed.wins, base.wins),
    badges: Array.isArray(parsed.badges) ? parsed.badges : base.badges,
    dailyHistory:
      parsed.dailyHistory &&
      typeof parsed.dailyHistory === "object" &&
      !Array.isArray(parsed.dailyHistory)
        ? parsed.dailyHistory
        : base.dailyHistory,
    recentMatches: Array.isArray(parsed.recentMatches)
      ? parsed.recentMatches
      : base.recentMatches,
    categoryStats: {
      trivia: normalizeCatStat(rawCats.trivia, base.categoryStats.trivia),
      logic: normalizeCatStat(rawCats.logic, base.categoryStats.logic),
      geo: normalizeCatStat(rawCats.geo, base.categoryStats.geo),
      history: normalizeCatStat(rawCats.history, base.categoryStats.history),
      sports: normalizeCatStat(rawCats.sports, base.categoryStats.sports),
      math: normalizeCatStat(rawCats.math, base.categoryStats.math),
    },
  };
}

export function loadUserProfile(): UserProfile {
  if (typeof window === "undefined") return cloneDefaultProfile();
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return cloneDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return normalizeUserProfile(parsed);
  } catch {
    return cloneDefaultProfile();
  }
}

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  if (typeof window.dispatchEvent === "function" && typeof Event === "function") {
    window.dispatchEvent(new Event("gba-profile-updated"));
  }
}

export function loadCountries(): CountryStats[] {
  if (typeof window === "undefined") return cloneCountries(INITIAL_COUNTRIES);
  try {
    const raw = localStorage.getItem(COUNTRIES_KEY);
    if (!raw) return cloneCountries(INITIAL_COUNTRIES);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return cloneCountries(INITIAL_COUNTRIES);
    return parsed as CountryStats[];
  } catch {
    return cloneCountries(INITIAL_COUNTRIES);
  }
}

export function saveCountries(countries: CountryStats[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(COUNTRIES_KEY, JSON.stringify(countries));
}

function updateCountryAccuracy(
  country: CountryStats,
  categoryResults: { category: Exclude<CategoryId, "mixed">; correct: boolean }[]
): void {
  if (categoryResults.length === 0) return;
  const correctCount = categoryResults.filter((r) => r.correct).length;
  const roundAccuracy = (correctCount / categoryResults.length) * 100;
  const prevGames = Math.max(0, country.games);
  const weighted =
    prevGames === 0
      ? roundAccuracy
      : (country.accuracy * prevGames + roundAccuracy) / (prevGames + 1);
  country.accuracy = Math.max(0, Math.min(100, Math.round(weighted)));
}

export function recordMatchResult(params: {
  opponentName: string;
  opponentCountryCode: string;
  myScore: number;
  oppScore: number;
  mode: string;
  categoryResults: { category: Exclude<CategoryId, "mixed">; correct: boolean }[];
}): { profile: UserProfile; countries: CountryStats[]; eloDelta: number } {
  const profile = loadUserProfile();
  const countries = loadCountries();

  const result: "win" | "loss" | "draw" =
    params.myScore > params.oppScore
      ? "win"
      : params.myScore < params.oppScore
      ? "loss"
      : "draw";

  const eloDelta = result === "win" ? 16 : result === "loss" ? -12 : 2;
  profile.elo = Math.max(1000, profile.elo + eloDelta);
  profile.gamesPlayed += 1;

  if (result === "win") {
    profile.wins += 1;
    profile.streak += 1;
    profile.bestStreak = Math.max(profile.bestStreak, profile.streak);
  } else if (result === "loss") {
    profile.streak = 0;
  }

  for (const item of params.categoryResults) {
    const stat = profile.categoryStats[item.category];
    if (stat) {
      stat.total += 1;
      if (item.correct) stat.correct += 1;
    }
  }

  // Unlock badges
  const badges = new Set(profile.badges);
  if (profile.gamesPlayed >= 1) badges.add("First Blood");
  if (profile.streak >= 3) badges.add("3-Win Streak");
  if (profile.elo >= 1530) badges.add("Top Tier Brain");
  if (params.myScore === 5) badges.add("Perfect 5/5");
  profile.badges = Array.from(badges);

  profile.recentMatches = [
    {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      opponentName: params.opponentName,
      opponentCountry: params.opponentCountryCode,
      myScore: params.myScore,
      oppScore: params.oppScore,
      result,
      mode: params.mode,
      eloDelta,
      playedAt: new Date().toISOString(),
    },
    ...profile.recentMatches.slice(0, 14),
  ];

  // Update country Elo, accuracy, and head-to-head locally
  const myCountry = countries.find((c) => c.code === profile.countryCode);
  if (myCountry) {
    updateCountryAccuracy(myCountry, params.categoryResults);
    myCountry.games += 1;
    if (result === "win") myCountry.rawElo += 1;
    if (result === "loss") myCountry.rawElo = Math.max(1200, myCountry.rawElo - 1);

    myCountry.h2h = { ...(myCountry.h2h || {}) };
    const existingH2H = myCountry.h2h[params.opponentCountryCode] ?? {
      wins: 0,
      losses: 0,
      draws: 0,
    };
    myCountry.h2h[params.opponentCountryCode] = {
      wins: existingH2H.wins + (result === "win" ? 1 : 0),
      losses: existingH2H.losses + (result === "loss" ? 1 : 0),
      draws: existingH2H.draws + (result === "draw" ? 1 : 0),
    };
  }

  saveUserProfile(profile);
  saveCountries(countries);
  return { profile, countries, eloDelta };
}

export function recordDailyResult(params: {
  dateStr: string;
  score: number;
  grid: ("hit" | "miss")[];
  categoryResults: { category: Exclude<CategoryId, "mixed">; correct: boolean }[];
}): { profile: UserProfile; countries: CountryStats[] } {
  const profile = loadUserProfile();
  const countries = loadCountries();

  if (profile.dailyHistory[params.dateStr]) {
    return { profile, countries };
  }

  profile.dailyHistory[params.dateStr] = {
    score: params.score,
    grid: params.grid,
    completedAt: new Date().toISOString(),
  };

  for (const item of params.categoryResults) {
    const stat = profile.categoryStats[item.category];
    if (stat) {
      stat.total += 1;
      if (item.correct) stat.correct += 1;
    }
  }

  profile.gamesPlayed += 1;
  const eloDelta = params.score >= 3 ? 12 : params.score === 2 ? 2 : -6;
  profile.elo = Math.max(1000, profile.elo + eloDelta);

  if (params.score >= 3) {
    profile.streak += 1;
    profile.bestStreak = Math.max(profile.bestStreak, profile.streak);
  } else {
    profile.streak = 0;
  }

  const badges = new Set(profile.badges);
  badges.add("Daily Challenger");
  if (params.score === 5) badges.add("Perfect 5/5");
  if (profile.streak >= 3) badges.add("3-Win Streak");
  if (profile.elo >= 1530) badges.add("Top Tier Brain");
  profile.badges = Array.from(badges);

  const myCountry = countries.find((c) => c.code === profile.countryCode);
  if (myCountry) {
    updateCountryAccuracy(myCountry, params.categoryResults);
    myCountry.games += 1;
    if (params.score >= 4) myCountry.rawElo += 1;
    if (params.score <= 1) myCountry.rawElo = Math.max(1200, myCountry.rawElo - 1);
  }

  saveUserProfile(profile);
  saveCountries(countries);
  return { profile, countries };
}
