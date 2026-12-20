import { describe, expect, test } from "bun:test";
import {
  getDailyChallengeQuestions,
  getDuelQuestions,
  haversineKm,
  QUESTION_BANK,
} from "../../src/lib/questions";
import type { CategoryId, QuestionFormat } from "../../src/lib/types";

const NON_MIXED_CATEGORIES: Exclude<CategoryId, "mixed">[] = [
  "trivia",
  "geo",
  "history",
  "logic",
  "sports",
  "math",
];

const VALID_FORMATS: QuestionFormat[] = ["trivia", "logic", "geopin", "guess"];

describe("QUESTION_BANK integrity", () => {
  test("has at least 5 questions in every non-mixed category", () => {
    for (const category of NON_MIXED_CATEGORIES) {
      const inCategory = QUESTION_BANK.filter((q) => q.category === category);
      expect(inCategory.length).toBeGreaterThanOrEqual(5);
    }
  });

  test("has unique non-empty IDs for all questions", () => {
    const ids = QUESTION_BANK.map((q) => q.id);
    for (const id of ids) {
      expect(id.trim().length).toBeGreaterThan(0);
    }
    expect(new Set(ids).size).toBe(QUESTION_BANK.length);
  });

  test("every question has valid format, category, prompt, explanation, and format-specific fields", () => {
    for (const q of QUESTION_BANK) {
      expect(VALID_FORMATS).toContain(q.format);
      expect(NON_MIXED_CATEGORIES).toContain(q.category);
      expect(q.prompt.trim().length).toBeGreaterThan(0);
      expect(q.explanation.trim().length).toBeGreaterThan(0);

      if (q.format === "trivia" || q.format === "logic") {
        expect(Array.isArray(q.options)).toBe(true);
        const options = q.options!;
        expect(options.length).toBeGreaterThanOrEqual(2);
        for (const opt of options) {
          expect(opt.trim().length).toBeGreaterThan(0);
        }
        expect(typeof q.correctIndex).toBe("number");
        expect(Number.isInteger(q.correctIndex)).toBe(true);
        expect(q.correctIndex!).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex!).toBeLessThan(options.length);
      }

      if (q.format === "geopin") {
        expect(Array.isArray(q.targetCoords)).toBe(true);
        expect(q.targetCoords).toHaveLength(2);
        const [lng, lat] = q.targetCoords!;
        expect(lng).toBeGreaterThanOrEqual(-180);
        expect(lng).toBeLessThanOrEqual(180);
        expect(lat).toBeGreaterThanOrEqual(-90);
        expect(lat).toBeLessThanOrEqual(90);
        expect(typeof q.targetPlace).toBe("string");
        expect(q.targetPlace!.trim().length).toBeGreaterThan(0);
        if (q.toleranceKm !== undefined) {
          expect(q.toleranceKm).toBeGreaterThan(0);
        }
      }

      if (q.format === "guess") {
        expect(typeof q.targetValue).toBe("number");
        expect(typeof q.min).toBe("number");
        expect(typeof q.max).toBe("number");
        expect(q.min!).toBeLessThanOrEqual(q.targetValue!);
        expect(q.targetValue!).toBeLessThanOrEqual(q.max!);
        if (q.step !== undefined) {
          expect(q.step).toBeGreaterThan(0);
        }
      }
    }
  });

  test("every question with category 'geo' has format 'geopin'", () => {
    const geoQuestions = QUESTION_BANK.filter((q) => q.category === "geo");
    expect(geoQuestions.length).toBeGreaterThanOrEqual(5);
    for (const q of geoQuestions) {
      expect(q.format).toBe("geopin");
    }
  });
});

describe("getDuelQuestions", () => {
  test("returns 5 questions strictly matching each non-mixed category", () => {
    for (const category of NON_MIXED_CATEGORIES) {
      const qs = getDuelQuestions(category, 5);
      expect(qs).toHaveLength(5);
      const ids = new Set(qs.map((q) => q.id));
      expect(ids.size).toBe(5);
      for (const q of qs) {
        expect(q.category).toBe(category);
      }
    }
  });

  test("geo category returns 5 questions all with format 'geopin' across 25 iterations", () => {
    for (let i = 0; i < 25; i++) {
      const qs = getDuelQuestions("geo", 5);
      expect(qs).toHaveLength(5);
      expect(new Set(qs.map((q) => q.id)).size).toBe(5);
      for (const q of qs) {
        expect(q.category).toBe("geo");
        expect(q.format).toBe("geopin");
      }
    }
  });

  test("mixed mode returns 5 unique questions covering all 4 formats", () => {
    const qs = getDuelQuestions("mixed", 5);
    expect(qs).toHaveLength(5);
    expect(new Set(qs.map((q) => q.id)).size).toBe(5);
    const formats = new Set(qs.map((q) => q.format));
    for (const fmt of VALID_FORMATS) {
      expect(formats.has(fmt)).toBe(true);
    }
  });

  test("handles count <= 0 and exact counts < 4 or > 4 in mixed mode", () => {
    expect(getDuelQuestions("mixed", 0)).toEqual([]);
    expect(getDuelQuestions("mixed", -2)).toEqual([]);
    expect(getDuelQuestions("trivia", 0)).toEqual([]);
    expect(getDuelQuestions("trivia", -1)).toEqual([]);

    const two = getDuelQuestions("mixed", 2);
    expect(two).toHaveLength(2);
    expect(new Set(two.map((q) => q.id)).size).toBe(2);

    const three = getDuelQuestions("mixed", 3);
    expect(three).toHaveLength(3);
    expect(new Set(three.map((q) => q.id)).size).toBe(3);

    const ten = getDuelQuestions("mixed", 10);
    expect(ten).toHaveLength(10);
    expect(new Set(ten.map((q) => q.id)).size).toBe(10);
  });
});

describe("getDailyChallengeQuestions", () => {
  test("is deterministic for a given dateStr and returns 5 unique questions covering all 4 formats", () => {
    const first = getDailyChallengeQuestions("2026-12-20");
    const second = getDailyChallengeQuestions("2026-12-20");

    expect(first).toHaveLength(5);
    expect(first.map((q) => q.id)).toEqual(second.map((q) => q.id));
    expect(new Set(first.map((q) => q.id)).size).toBe(5);

    const formats = new Set(first.map((q) => q.format));
    for (const fmt of VALID_FORMATS) {
      expect(formats.has(fmt)).toBe(true);
    }
  });

  test("produces different question sets across different dates", () => {
    const dates = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"];
    const signatures = new Set(
      dates.map((d) =>
        getDailyChallengeQuestions(d)
          .map((q) => q.id)
          .join(",")
      )
    );
    expect(signatures.size).toBeGreaterThan(1);
  });
});

describe("haversineKm", () => {
  test("returns 0 for identical coordinates", () => {
    expect(haversineKm([0, 0], [0, 0])).toBe(0);
    expect(haversineKm([139.6917, 35.6895], [139.6917, 35.6895])).toBe(0);
  });

  test("computes accurate great-circle distance between NYC and London (~5570 km)", () => {
    const nyc: [number, number] = [-74.006, 40.7128];
    const london: [number, number] = [-0.1276, 51.5072];
    const dist = haversineKm(nyc, london);
    expect(dist).toBeGreaterThanOrEqual(5550);
    expect(dist).toBeLessThanOrEqual(5590);
  });

  test("is symmetric", () => {
    const cairo: [number, number] = [31.2357, 30.0444];
    const sydney: [number, number] = [151.2093, -33.8688];
    expect(haversineKm(cairo, sydney)).toBe(haversineKm(sydney, cairo));
  });

  test("matches expected equator degree and antipodal distances", () => {
    // 1 degree along equator ≈ 111 km
    const oneDeg = haversineKm([0, 0], [1, 0]);
    expect(oneDeg).toBeGreaterThanOrEqual(110);
    expect(oneDeg).toBeLessThanOrEqual(112);

    // Antipodal points on equator ≈ pi * 6371 ≈ 20015 km
    const antipodal = haversineKm([0, 0], [180, 0]);
    expect(antipodal).toBeGreaterThanOrEqual(20000);
    expect(antipodal).toBeLessThanOrEqual(20030);
  });

  test("never returns NaN for near-antipodal coordinates", () => {
    const d1 = haversineKm([12.3456789, -88.4], [12.3456789 - 180, 88.4]);
    expect(Number.isNaN(d1)).toBe(false);
    expect(Number.isFinite(d1)).toBe(true);
    expect(d1).toBeGreaterThanOrEqual(20000);
    expect(d1).toBeLessThanOrEqual(20030);

    for (let i = 0; i <= 100; i++) {
      const lat = -89 + i * 0.1;
      const d = haversineKm([12.3456789, lat], [12.3456789 - 180, -lat]);
      expect(Number.isNaN(d)).toBe(false);
    }
  });
});
