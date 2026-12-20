import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { INITIAL_COUNTRIES } from "../../src/lib/countries";
import {
  DEFAULT_PROFILE,
  loadCountries,
  loadUserProfile,
  normalizeUserProfile,
  recordDailyResult,
  recordMatchResult,
  saveCountries,
  saveUserProfile,
} from "../../src/lib/storage";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const g = globalThis as Record<string, unknown>;
let hadWindow = false;
let originalWindow: unknown;
let hadLocalStorage = false;
let originalLocalStorage: unknown;

beforeEach(() => {
  hadWindow = "window" in g;
  originalWindow = g.window;
  hadLocalStorage = "localStorage" in g;
  originalLocalStorage = g.localStorage;

  const memStorage = createMemoryStorage();
  g.window = {};
  g.localStorage = memStorage;
});

afterEach(() => {
  if (hadWindow) {
    g.window = originalWindow;
  } else {
    delete g.window;
  }
  if (hadLocalStorage) {
    g.localStorage = originalLocalStorage;
  } else {
    delete g.localStorage;
  }
});

describe("loadUserProfile", () => {
  test("returns default profile when window is undefined (SSR)", () => {
    delete g.window;
    const profile = loadUserProfile();
    expect(profile).toEqual(DEFAULT_PROFILE);
    expect(profile).not.toBe(DEFAULT_PROFILE);
  });

  test("returns default profile when localStorage is empty", () => {
    const profile = loadUserProfile();
    expect(profile).toEqual(DEFAULT_PROFILE);
  });

  test("falls back to default profile when localStorage contains corrupt JSON", () => {
    (g.localStorage as Storage).setItem("gba_user_profile_v1", "{not-valid-json");
    const profile = loadUserProfile();
    expect(profile).toEqual(DEFAULT_PROFILE);
  });

  test("normalizes partial categoryStats, dailyHistory, badges, and recentMatches", () => {
    (g.localStorage as Storage).setItem(
      "gba_user_profile_v1",
      JSON.stringify({
        name: "Ada",
        elo: 1620,
        badges: "invalid-not-array",
        dailyHistory: null,
        recentMatches: null,
        categoryStats: {
          trivia: { correct: 4, total: 5 },
        },
      })
    );

    const profile = loadUserProfile();
    expect(profile.name).toBe("Ada");
    expect(profile.elo).toBe(1620);
    expect(profile.badges).toEqual(DEFAULT_PROFILE.badges);
    expect(profile.dailyHistory).toEqual({});
    expect(profile.recentMatches).toEqual([]);
    expect(profile.categoryStats.trivia).toEqual({ correct: 4, total: 5 });
    expect(profile.categoryStats.logic).toEqual({ correct: 0, total: 0 });
    expect(profile.categoryStats.geo).toEqual({ correct: 0, total: 0 });
    expect(profile.categoryStats.history).toEqual({ correct: 0, total: 0 });
    expect(profile.categoryStats.sports).toEqual({ correct: 0, total: 0 });
    expect(profile.categoryStats.math).toEqual({ correct: 0, total: 0 });
  });

  test("normalizeUserProfile rejects array, NaN, null, and malformed nested fields", () => {
    expect(normalizeUserProfile([] as unknown as Partial<typeof DEFAULT_PROFILE>)).toEqual(
      DEFAULT_PROFILE
    );
    expect(normalizeUserProfile(null)).toEqual(DEFAULT_PROFILE);

    const normalized = normalizeUserProfile({
      name: 123 as unknown as string,
      countryCode: "",
      elo: Number.NaN,
      streak: -3,
      bestStreak: "bad" as unknown as number,
      gamesPlayed: Number.POSITIVE_INFINITY,
      wins: null as unknown as number,
      dailyHistory: [] as unknown as typeof DEFAULT_PROFILE.dailyHistory,
      categoryStats: {
        trivia: null as unknown as { correct: number; total: number },
        logic: { correct: Number.NaN, total: -2 },
      } as unknown as typeof DEFAULT_PROFILE.categoryStats,
    });

    expect(normalized).toEqual(DEFAULT_PROFILE);
  });
});

describe("saveUserProfile", () => {
  test("persists profile and dispatches gba-profile-updated event when available", () => {
    const events: string[] = [];
    (g.window as { dispatchEvent?: (e: Event) => boolean }).dispatchEvent = (
      e: Event
    ) => {
      events.push(e.type);
      return true;
    };

    saveUserProfile({ ...DEFAULT_PROFILE, name: "EventTester" });
    expect(loadUserProfile().name).toBe("EventTester");
    expect(events).toEqual(["gba-profile-updated"]);
  });
});

describe("loadCountries and saveCountries", () => {
  test("returns cloned INITIAL_COUNTRIES on SSR, empty localStorage, corrupt JSON, or non-array JSON", () => {
    delete g.window;
    const ssrCountries = loadCountries();
    expect(ssrCountries).toEqual(INITIAL_COUNTRIES);
    expect(ssrCountries).not.toBe(INITIAL_COUNTRIES);

    g.window = {};
    expect(loadCountries()).toEqual(INITIAL_COUNTRIES);

    (g.localStorage as Storage).setItem("gba_countries_v1", "{bad-json");
    expect(loadCountries()).toEqual(INITIAL_COUNTRIES);

    (g.localStorage as Storage).setItem("gba_countries_v1", "null");
    expect(loadCountries()).toEqual(INITIAL_COUNTRIES);

    (g.localStorage as Storage).setItem("gba_countries_v1", "{}");
    expect(loadCountries()).toEqual(INITIAL_COUNTRIES);
  });

  test("round-trips saveCountries and does not mutate INITIAL_COUNTRIES in-place", () => {
    const initialIndia = INITIAL_COUNTRIES.find((c) => c.code === "IN")!;
    const origGames = initialIndia.games;
    const origUsWins = initialIndia.h2h.US?.wins ?? 0;

    const loaded = loadCountries();
    const india = loaded.find((c) => c.code === "IN")!;
    india.games = origGames + 99;
    india.h2h.US = { wins: origUsWins + 5, losses: 0, draws: 0 };
    saveCountries(loaded);

    const reloaded = loadCountries();
    expect(reloaded.find((c) => c.code === "IN")!.games).toBe(origGames + 99);
    expect(INITIAL_COUNTRIES.find((c) => c.code === "IN")!.games).toBe(origGames);
    expect(INITIAL_COUNTRIES.find((c) => c.code === "IN")!.h2h.US?.wins ?? 0).toBe(
      origUsWins
    );
  });
});

describe("recordMatchResult", () => {
  test("handles win: +16 Elo, streak/bestStreak, categoryStats, First Blood badge, and country stats", () => {
    const beforeCountry = loadCountries().find((c) => c.code === DEFAULT_PROFILE.countryCode)!;
    const beforeGames = beforeCountry.games;
    const beforeRawElo = beforeCountry.rawElo;
    const beforeJpWins = beforeCountry.h2h.JP?.wins ?? 0;

    const { profile, countries, eloDelta } = recordMatchResult({
      opponentName: "Bot JP",
      opponentCountryCode: "JP",
      myScore: 4,
      oppScore: 2,
      mode: "mixed",
      categoryResults: [
        { category: "trivia", correct: true },
        { category: "logic", correct: true },
        { category: "geo", correct: false },
        { category: "history", correct: true },
        { category: "math", correct: true },
      ],
    });

    expect(eloDelta).toBe(16);
    expect(profile.elo).toBe(1516);
    expect(profile.gamesPlayed).toBe(1);
    expect(profile.wins).toBe(1);
    expect(profile.streak).toBe(1);
    expect(profile.bestStreak).toBe(1);
    expect(profile.badges).toContain("First Blood");
    expect(profile.categoryStats.trivia).toEqual({ correct: 1, total: 1 });
    expect(profile.categoryStats.geo).toEqual({ correct: 0, total: 1 });
    expect(profile.recentMatches).toHaveLength(1);
    expect(profile.recentMatches[0].result).toBe("win");

    const afterCountry = countries.find((c) => c.code === profile.countryCode)!;
    expect(afterCountry.games).toBe(beforeGames + 1);
    expect(afterCountry.rawElo).toBe(beforeRawElo + 1);
    expect(afterCountry.h2h.JP.wins).toBe(beforeJpWins + 1);
  });

  test("handles loss: -12 Elo, Elo floor 1000, streak reset, and country rawElo -1", () => {
    saveUserProfile({
      ...DEFAULT_PROFILE,
      elo: 1005,
      streak: 4,
      bestStreak: 4,
    });
    const beforeCountry = loadCountries().find((c) => c.code === DEFAULT_PROFILE.countryCode)!;
    const beforeRawElo = beforeCountry.rawElo;
    const beforeUsLosses = beforeCountry.h2h.US?.losses ?? 0;

    const { profile, countries, eloDelta } = recordMatchResult({
      opponentName: "Bot US",
      opponentCountryCode: "US",
      myScore: 1,
      oppScore: 4,
      mode: "trivia",
      categoryResults: [{ category: "trivia", correct: false }],
    });

    expect(eloDelta).toBe(-12);
    expect(profile.elo).toBe(1000);
    expect(profile.streak).toBe(0);
    expect(profile.bestStreak).toBe(4);
    expect(profile.recentMatches[0].result).toBe("loss");

    const afterCountry = countries.find((c) => c.code === profile.countryCode)!;
    expect(afterCountry.rawElo).toBe(beforeRawElo - 1);
    expect(afterCountry.h2h.US.losses).toBe(beforeUsLosses + 1);
  });

  test("handles draw: +2 Elo, preserves streak, and increments h2h draws", () => {
    saveUserProfile({
      ...DEFAULT_PROFILE,
      elo: 1500,
      streak: 2,
      bestStreak: 2,
    });
    const beforeCountry = loadCountries().find((c) => c.code === DEFAULT_PROFILE.countryCode)!;
    const beforeRawElo = beforeCountry.rawElo;
    const beforeGbDraws = beforeCountry.h2h.GB?.draws ?? 0;

    const { profile, countries, eloDelta } = recordMatchResult({
      opponentName: "Bot GB",
      opponentCountryCode: "GB",
      myScore: 3,
      oppScore: 3,
      mode: "geo",
      categoryResults: [{ category: "geo", correct: true }],
    });

    expect(eloDelta).toBe(2);
    expect(profile.elo).toBe(1502);
    expect(profile.streak).toBe(2);
    expect(profile.recentMatches[0].result).toBe("draw");

    const afterCountry = countries.find((c) => c.code === profile.countryCode)!;
    expect(afterCountry.rawElo).toBe(beforeRawElo);
    expect(afterCountry.h2h.GB.draws).toBe(beforeGbDraws + 1);
  });

  test("unlocks 3-Win Streak, Top Tier Brain, and Perfect 5/5 badges and caps recentMatches at 15", () => {
    for (let i = 0; i < 17; i++) {
      recordMatchResult({
        opponentName: `Opp-${i}`,
        opponentCountryCode: "DE",
        myScore: 5,
        oppScore: 1,
        mode: "mixed",
        categoryResults: [{ category: "logic", correct: true }],
      });
    }

    const profile = loadUserProfile();
    expect(profile.badges).toContain("First Blood");
    expect(profile.badges).toContain("3-Win Streak");
    expect(profile.badges).toContain("Top Tier Brain");
    expect(profile.badges).toContain("Perfect 5/5");
    expect(profile.recentMatches).toHaveLength(15);
    expect(profile.recentMatches[0].opponentName).toBe("Opp-16");
    const ids = profile.recentMatches.map((m) => m.id);
    expect(new Set(ids).size).toBe(15);
  });
});

describe("recordDailyResult", () => {
  test("records dailyHistory, updates categoryStats, streak, elo, badges, and country stats", () => {
    const beforeCountry = loadCountries().find((c) => c.code === DEFAULT_PROFILE.countryCode)!;
    const beforeGames = beforeCountry.games;
    const beforeRawElo = beforeCountry.rawElo;
    const { profile, countries } = recordDailyResult({
      dateStr: "2026-12-20",
      score: 5,
      grid: ["hit", "hit", "hit", "hit", "hit"],
      categoryResults: [
        { category: "trivia", correct: true },
        { category: "logic", correct: true },
        { category: "geo", correct: true },
        { category: "history", correct: true },
        { category: "math", correct: true },
      ],
    });

    expect(profile.dailyHistory["2026-12-20"]).toBeDefined();
    expect(profile.dailyHistory["2026-12-20"].score).toBe(5);
    expect(profile.dailyHistory["2026-12-20"].grid).toEqual([
      "hit",
      "hit",
      "hit",
      "hit",
      "hit",
    ]);
    expect(profile.gamesPlayed).toBe(1);
    expect(profile.elo).toBe(1512);
    expect(profile.streak).toBe(1);
    expect(profile.bestStreak).toBe(1);
    expect(profile.categoryStats.math).toEqual({ correct: 1, total: 1 });
    expect(profile.badges).toContain("Daily Challenger");
    expect(profile.badges).toContain("Perfect 5/5");

    const afterCountry = countries.find((c) => c.code === profile.countryCode)!;
    expect(afterCountry.games).toBe(beforeGames + 1);
    expect(afterCountry.rawElo).toBe(beforeRawElo + 1);
  });

  test("handles low daily score (<= 1): -6 Elo, streak reset, and country rawElo -1", () => {
    saveUserProfile({
      ...DEFAULT_PROFILE,
      elo: 1500,
      streak: 3,
      bestStreak: 3,
    });
    const beforeCountry = loadCountries().find((c) => c.code === DEFAULT_PROFILE.countryCode)!;
    const beforeRawElo = beforeCountry.rawElo;

    const { profile, countries } = recordDailyResult({
      dateStr: "2026-12-21",
      score: 1,
      grid: ["hit", "miss", "miss", "miss", "miss"],
      categoryResults: [{ category: "sports", correct: false }],
    });

    expect(profile.elo).toBe(1494);
    expect(profile.streak).toBe(0);
    expect(profile.bestStreak).toBe(3);

    const afterCountry = countries.find((c) => c.code === profile.countryCode)!;
    expect(afterCountry.rawElo).toBe(beforeRawElo - 1);
  });

  test("handles score === 2 (+2 Elo, streak reset) and score === 3 (+12 Elo, streak increment)", () => {
    saveUserProfile({
      ...DEFAULT_PROFILE,
      elo: 1500,
      streak: 2,
      bestStreak: 2,
    });
    const beforeRawElo = loadCountries().find(
      (c) => c.code === DEFAULT_PROFILE.countryCode
    )!.rawElo;

    const res2 = recordDailyResult({
      dateStr: "2026-12-22",
      score: 2,
      grid: ["hit", "hit", "miss", "miss", "miss"],
      categoryResults: [{ category: "logic", correct: true }],
    });
    expect(res2.profile.elo).toBe(1502);
    expect(res2.profile.streak).toBe(0);
    expect(
      res2.countries.find((c) => c.code === res2.profile.countryCode)!.rawElo
    ).toBe(beforeRawElo);

    const res3 = recordDailyResult({
      dateStr: "2026-12-23",
      score: 3,
      grid: ["hit", "hit", "hit", "miss", "miss"],
      categoryResults: [{ category: "geo", correct: true }],
    });
    expect(res3.profile.elo).toBe(1514);
    expect(res3.profile.streak).toBe(1);
    expect(
      res3.countries.find((c) => c.code === res3.profile.countryCode)!.rawElo
    ).toBe(beforeRawElo);
  });

  test("clamps elo at 1000 on score === 0 and is idempotent for duplicate dateStr", () => {
    saveUserProfile({
      ...DEFAULT_PROFILE,
      elo: 1002,
      streak: 1,
      bestStreak: 1,
    });

    const first = recordDailyResult({
      dateStr: "2026-12-24",
      score: 0,
      grid: ["miss", "miss", "miss", "miss", "miss"],
      categoryResults: [{ category: "history", correct: false }],
    });
    expect(first.profile.elo).toBe(1000);
    expect(first.profile.gamesPlayed).toBe(1);
    const gamesAfterFirst = first.countries.find(
      (c) => c.code === first.profile.countryCode
    )!.games;

    const second = recordDailyResult({
      dateStr: "2026-12-24",
      score: 5,
      grid: ["hit", "hit", "hit", "hit", "hit"],
      categoryResults: [{ category: "history", correct: true }],
    });
    expect(second.profile.elo).toBe(1000);
    expect(second.profile.gamesPlayed).toBe(1);
    expect(second.profile.dailyHistory["2026-12-24"].score).toBe(0);
    expect(
      second.countries.find((c) => c.code === second.profile.countryCode)!.games
    ).toBe(gamesAfterFirst);
  });
});
