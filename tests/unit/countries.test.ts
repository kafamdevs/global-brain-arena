import { describe, expect, test } from "bun:test";
import {
  computeWeightedElo,
  INITIAL_COUNTRIES,
  LIVE_TICKER_EVENTS,
} from "../../src/lib/countries";

const VALID_REGIONS = ["Americas", "Europe", "Asia", "Oceania", "Africa"] as const;

describe("computeWeightedElo", () => {
  test("returns priorMean when games is 0", () => {
    expect(computeWeightedElo(1800, 0)).toBe(1500);
    expect(computeWeightedElo(1200, 0)).toBe(1500);
  });

  test("applies strong Bayesian shrinkage toward 1500 for low-game countries", () => {
    // Luxembourg: rawElo 1598, games 1120 -> (1120*1598 + 5000*1500) / 6120 ≈ 1518
    const luxWeighted = computeWeightedElo(1598, 1120);
    expect(luxWeighted).toBe(1518);
    expect(luxWeighted).toBeLessThan(1598);
    expect(Math.abs(luxWeighted - 1500)).toBeLessThan(Math.abs(1598 - luxWeighted));
  });

  test("keeps high-game countries close to their rawElo", () => {
    // Japan: rawElo 1584, games 194500 -> (194500*1584 + 5000*1500) / 199500 ≈ 1582
    const jpWeighted = computeWeightedElo(1584, 194500);
    expect(jpWeighted).toBe(1582);

    // High-game Japan outranks low-game Luxembourg despite lower rawElo
    const luxWeighted = computeWeightedElo(1598, 1120);
    expect(jpWeighted).toBeGreaterThan(luxWeighted);
  });

  test("respects custom priorMean and priorWeight", () => {
    expect(computeWeightedElo(1600, 100, 1400, 100)).toBe(1500);
    expect(computeWeightedElo(1700, 300, 1300, 100)).toBe(1600);
  });

  test("handles zero/negative weights and negative games without returning NaN or Infinity", () => {
    expect(computeWeightedElo(1800, 0, 1500, 0)).toBe(1500);
    expect(computeWeightedElo(1800, -100, 1500, 0)).toBe(1500);
    expect(computeWeightedElo(1800, 0, 1500.4, -50)).toBe(1500);
    expect(computeWeightedElo(1800, -5000, 1500, 5000)).toBe(1500);
  });
});

describe("INITIAL_COUNTRIES", () => {
  test("contains a non-empty list of countries with unique code and isoNumeric", () => {
    expect(INITIAL_COUNTRIES.length).toBeGreaterThan(10);
    const codes = INITIAL_COUNTRIES.map((c) => c.code);
    const isos = INITIAL_COUNTRIES.map((c) => c.isoNumeric);
    expect(new Set(codes).size).toBe(INITIAL_COUNTRIES.length);
    expect(new Set(isos).size).toBe(INITIAL_COUNTRIES.length);
  });

  test("every country has valid non-empty fields and valid numeric ranges", () => {
    for (const c of INITIAL_COUNTRIES) {
      expect(c.code.trim().length).toBeGreaterThan(0);
      expect(c.isoNumeric.trim().length).toBeGreaterThan(0);
      expect(c.name.trim().length).toBeGreaterThan(0);
      expect(c.flag.trim().length).toBeGreaterThan(0);
      expect(c.topCategory.trim().length).toBeGreaterThan(0);
      expect(VALID_REGIONS as readonly string[]).toContain(c.region);
      expect(c.rawElo).toBeGreaterThan(0);
      expect(c.games).toBeGreaterThanOrEqual(0);
      expect(c.accuracy).toBeGreaterThanOrEqual(0);
      expect(c.accuracy).toBeLessThanOrEqual(100);
      expect(c.seasonTrophies).toBeGreaterThanOrEqual(0);
      expect(typeof c.h2h).toBe("object");
      for (const record of Object.values(c.h2h)) {
        expect(record.wins).toBeGreaterThanOrEqual(0);
        expect(record.losses).toBeGreaterThanOrEqual(0);
        expect(record.draws).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test("every country satisfies firestore.rules create bounds", () => {
    for (const c of INITIAL_COUNTRIES) {
      expect(c.code.length).toBeGreaterThanOrEqual(2);
      expect(c.code.length).toBeLessThanOrEqual(3);
      expect(c.name.length).toBeGreaterThanOrEqual(2);
      expect(c.name.length).toBeLessThanOrEqual(60);
      expect(c.rawElo).toBeGreaterThanOrEqual(100);
      expect(c.rawElo).toBeLessThanOrEqual(3500);
      expect(c.games).toBeGreaterThanOrEqual(0);
      expect(c.games).toBeLessThanOrEqual(10000000);
      expect(c.seasonTrophies).toBeGreaterThanOrEqual(0);
      expect(c.accuracy).toBeGreaterThanOrEqual(0);
      expect(c.accuracy).toBeLessThanOrEqual(100);
    }
  });
});

describe("LIVE_TICKER_EVENTS", () => {
  test("contains non-empty ticker event strings", () => {
    expect(Array.isArray(LIVE_TICKER_EVENTS)).toBe(true);
    expect(LIVE_TICKER_EVENTS.length).toBeGreaterThan(0);
    for (const event of LIVE_TICKER_EVENTS) {
      expect(typeof event).toBe("string");
      expect(event.trim().length).toBeGreaterThan(0);
    }
  });
});
