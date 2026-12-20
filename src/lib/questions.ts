import { CategoryId, Question } from "./types";

export const QUESTION_BANK: Question[] = [
  // --- LOGIC & PATTERN IQ (Language-Neutral) ---
  {
    id: "log-1",
    format: "logic",
    category: "logic",
    prompt: "What number completes the sequence?",
    visualCue: "2  →  6  →  12  →  20  →  30  →  ?",
    options: ["38", "40", "42", "44"],
    correctIndex: 2,
    explanation: "The differences increase by 2 each step: +4, +6, +8, +10, +12 (30 + 12 = 42).",
  },
  {
    id: "log-2",
    format: "logic",
    category: "logic",
    prompt: "Which shape completes the 3-step rotation pattern?",
    visualCue: "▲  →  ▶  →  ▼  →  ?",
    options: ["◀", "▲", "◆", "▼"],
    correctIndex: 0,
    explanation: "Each step rotates 90° clockwise: Up → Right → Down → Left (◀).",
  },
  {
    id: "log-3",
    format: "logic",
    category: "math",
    prompt: "Mental Math Sprint: What is 15% of 240?",
    visualCue: "15% × 240 = ?",
    options: ["32", "36", "38", "42"],
    correctIndex: 1,
    explanation: "10% of 240 is 24, and 5% is 12. Together: 24 + 12 = 36.",
  },
  {
    id: "log-4",
    format: "logic",
    category: "logic",
    prompt: "Find the missing value in the logic pattern:",
    visualCue: "[3, 5 → 16]   [4, 7 → 29]   [6, 4 → ?]",
    options: ["23", "25", "27", "29"],
    correctIndex: 1,
    explanation: "Rule: (first × second) + 1. Since 6 × 4 + 1 = 25, the missing number is 25.",
  },
  {
    id: "log-5",
    format: "logic",
    category: "math",
    prompt: "A clock shows 3:15. What is the acute angle between the hour and minute hands?",
    visualCue: "🕒 03:15",
    options: ["0°", "7.5°", "15°", "22.5°"],
    correctIndex: 1,
    explanation: "At 3:15, the minute hand is at 90°, and the hour hand has moved a quarter of the way from 3 to 4 (90° + 7.5° = 97.5°), leaving 7.5°.",
  },

  // --- GEO-PIN (Interactive Map Click) ---
  {
    id: "geo-1",
    format: "geopin",
    category: "geo",
    prompt: "Pinpoint Cairo, Egypt on the world map!",
    targetCoords: [31.2357, 30.0444],
    targetPlace: "Cairo, Egypt",
    toleranceKm: 1200,
    explanation: "Cairo sits near the Nile Delta in northeastern Egypt (30.0° N, 31.2° E).",
  },
  {
    id: "geo-2",
    format: "geopin",
    category: "geo",
    prompt: "Pinpoint Tokyo, Japan on the world map!",
    targetCoords: [139.6917, 35.6895],
    targetPlace: "Tokyo, Japan",
    toleranceKm: 1200,
    explanation: "Tokyo lies on Tokyo Bay on the southeastern coast of Honshu (35.7° N, 139.7° E).",
  },
  {
    id: "geo-3",
    format: "geopin",
    category: "geo",
    prompt: "Pinpoint Rio de Janeiro, Brazil on the world map!",
    targetCoords: [-43.1729, -22.9068],
    targetPlace: "Rio de Janeiro, Brazil",
    toleranceKm: 1400,
    explanation: "Rio de Janeiro is on Brazil's Atlantic coast at 22.9° S, 43.2° W.",
  },
  {
    id: "geo-4",
    format: "geopin",
    category: "geo",
    prompt: "Pinpoint Reykjavik, Iceland — the world's northernmost capital!",
    targetCoords: [-21.9426, 64.1466],
    targetPlace: "Reykjavik, Iceland",
    toleranceKm: 1200,
    explanation: "Reykjavik sits in southwestern Iceland at 64.1° N, just south of the Arctic Circle.",
  },
  {
    id: "geo-5",
    format: "geopin",
    category: "geo",
    prompt: "Pinpoint Sydney, Australia on the world map!",
    targetCoords: [151.2093, -33.8688],
    targetPlace: "Sydney, Australia",
    toleranceKm: 1400,
    explanation: "Sydney is located on Australia's southeastern Tasman Sea coast (33.9° S, 151.2° E).",
  },

  // --- CLOSEST GUESS (Estimation) ---
  {
    id: "guess-1",
    format: "guess",
    category: "history",
    prompt: "In what year did the Berlin Wall fall?",
    targetValue: 1989,
    min: 1945,
    max: 2010,
    step: 1,
    unit: "",
    explanation: "The Berlin Wall fell on November 9, 1989, paving the way for German reunification.",
  },
  {
    id: "guess-2",
    format: "guess",
    category: "trivia",
    prompt: "What is the height of Mount Everest above sea level (in meters)?",
    targetValue: 8849,
    min: 5000,
    max: 12000,
    step: 10,
    unit: "m",
    explanation: "Mount Everest's official elevation is 8,848.86 m (rounded to 8,849 m).",
  },
  {
    id: "guess-3",
    format: "guess",
    category: "history",
    prompt: "In what year did Apollo 11 first land humans on the Moon?",
    targetValue: 1969,
    min: 1950,
    max: 1990,
    step: 1,
    unit: "",
    explanation: "Neil Armstrong and Buzz Aldrin landed on the Moon on July 20, 1969.",
  },
  {
    id: "guess-4",
    format: "guess",
    category: "sports",
    prompt: "How many countries competed in the 2024 Paris Summer Olympics?",
    targetValue: 206,
    min: 100,
    max: 250,
    step: 1,
    unit: "teams",
    explanation: "206 National Olympic Committees (plus the Refugee Team and AIN) competed in Paris 2024.",
  },

  // --- CLASSIC TRIVIA (Culturally Neutral) ---
  {
    id: "triv-1",
    format: "trivia",
    category: "trivia",
    prompt: "Which element has the chemical symbol 'Au'?",
    options: ["Silver", "Gold", "Argon", "Aluminum"],
    correctIndex: 1,
    explanation: "'Au' comes from 'aurum', the Latin word for gold.",
  },
  {
    id: "triv-2",
    format: "trivia",
    category: "trivia",
    prompt: "Which planet in our solar system has the most confirmed moons?",
    options: ["Jupiter", "Saturn", "Uranus", "Neptune"],
    correctIndex: 1,
    explanation: "Saturn leads the solar system with over 140 confirmed moons, surpassing Jupiter.",
  },
  {
    id: "triv-3",
    format: "trivia",
    category: "history",
    prompt: "Which ancient civilization built the city of Machu Picchu?",
    options: ["Maya", "Aztec", "Inca", "Olmec"],
    correctIndex: 2,
    explanation: "Machu Picchu was built in the 15th century by the Inca Empire in modern-day Peru.",
  },
  {
    id: "triv-4",
    format: "trivia",
    category: "sports",
    prompt: "In tennis, what score follows 40–40 when a player wins the next point?",
    options: ["Match Point", "Deuce", "Advantage", "Break"],
    correctIndex: 2,
    explanation: "After 40–40 (Deuce), the player who wins the next point holds 'Advantage'.",
  },
  {
    id: "triv-5",
    format: "trivia",
    category: "trivia",
    prompt: "Which river carries the largest volume of water of any river on Earth?",
    options: ["Nile", "Amazon", "Yangtze", "Mississippi"],
    correctIndex: 1,
    explanation: "While the Nile rivals it in length, the Amazon discharges more water than the next seven largest rivers combined.",
  },
  {
    id: "triv-6",
    format: "trivia",
    category: "trivia",
    prompt: "Roughly how long does light from the Sun take to reach Earth?",
    options: ["8 seconds", "8 minutes", "8 hours", "Instantaneous"],
    correctIndex: 1,
    explanation: "Light travels ~150 million km from the Sun to Earth in about 8 minutes and 20 seconds.",
  },
  {
    id: "triv-7",
    format: "trivia",
    category: "history",
    prompt: "The Rosetta Stone helped scholars decipher which ancient writing system?",
    options: ["Cuneiform", "Egyptian Hieroglyphs", "Linear B", "Sanskrit"],
    correctIndex: 1,
    explanation: "Jean-François Champollion used the trilingual Rosetta Stone in 1822 to crack Egyptian hieroglyphs.",
  },
  {
    id: "triv-8",
    format: "trivia",
    category: "sports",
    prompt: "Which country has won the most FIFA Men's World Cup titles?",
    options: ["Germany", "Italy", "Argentina", "Brazil"],
    correctIndex: 3,
    explanation: "Brazil holds the record with 5 World Cup titles (1958, 1962, 1970, 1994, 2002).",
  },
  // --- ADDITIONAL VERIFIED QUESTIONS FOR >= 5 PER CATEGORY ---
  {
    id: "log-6",
    format: "logic",
    category: "logic",
    prompt: "What number completes the Fibonacci-style sequence?",
    visualCue: "1  →  1  →  2  →  3  →  5  →  8  →  ?",
    options: ["11", "12", "13", "15"],
    correctIndex: 2,
    explanation: "Each number is the sum of the two preceding numbers: 5 + 8 = 13.",
  },
  {
    id: "log-7",
    format: "logic",
    category: "logic",
    prompt: "If all Bloops are Razzies and all Razzies are Lazzies, which statement must be true?",
    visualCue: "Bloops ⊂ Razzies ⊂ Lazzies",
    options: [
      "All Lazzies are Bloops",
      "All Bloops are Lazzies",
      "No Bloops are Lazzies",
      "Some Lazzies are not Razzies",
    ],
    correctIndex: 1,
    explanation: "By transitive inclusion, since every Bloop is a Razzie and every Razzie is a Lazzie, all Bloops are Lazzies.",
  },
  {
    id: "math-1",
    format: "logic",
    category: "math",
    prompt: "What is the value of 2⁵ + 3²?",
    visualCue: "2⁵ + 3² = ?",
    options: ["39", "41", "43", "45"],
    correctIndex: 1,
    explanation: "2⁵ equals 32 and 3² equals 9, so 32 + 9 = 41.",
  },
  {
    id: "math-2",
    format: "logic",
    category: "math",
    prompt: "A train travels 180 km in 2 hours and 15 minutes. What is its average speed?",
    visualCue: "180 km ÷ 2.25 h = ?",
    options: ["75 km/h", "80 km/h", "85 km/h", "90 km/h"],
    correctIndex: 1,
    explanation: "2 hours 15 minutes is 2.25 hours, and 180 ÷ 2.25 = 80 km/h.",
  },
  {
    id: "math-3",
    format: "guess",
    category: "math",
    prompt: "What is the sum of the interior angles of a regular hexagon (in degrees)?",
    targetValue: 720,
    min: 360,
    max: 1080,
    step: 10,
    unit: "°",
    explanation: "An n-sided polygon has interior angle sum (n − 2) × 180°. For a hexagon (n = 6), 4 × 180° = 720°.",
  },
  {
    id: "triv-9",
    format: "trivia",
    category: "trivia",
    prompt: "Which gas makes up about 78% of Earth's atmosphere?",
    options: ["Oxygen", "Carbon Dioxide", "Nitrogen", "Argon"],
    correctIndex: 2,
    explanation: "Earth's dry atmosphere is roughly 78% nitrogen, 21% oxygen, and 1% argon and trace gases.",
  },
  {
    id: "triv-10",
    format: "trivia",
    category: "trivia",
    prompt: "How many bones are in the typical adult human body?",
    options: ["186", "206", "226", "246"],
    correctIndex: 1,
    explanation: "An adult human skeleton consists of 206 bones, down from around 270 at birth as several fuse together.",
  },
  {
    id: "triv-11",
    format: "trivia",
    category: "history",
    prompt: "In which year did the Titanic sink on its maiden voyage?",
    options: ["1905", "1912", "1918", "1923"],
    correctIndex: 1,
    explanation: "RMS Titanic struck an iceberg and sank in the North Atlantic on April 15, 1912.",
  },
  {
    id: "triv-12",
    format: "trivia",
    category: "history",
    prompt: "Who was the first woman to win a Nobel Prize (1903, Physics)?",
    options: ["Rosalind Franklin", "Marie Curie", "Ada Lovelace", "Dorothy Hodgkin"],
    correctIndex: 1,
    explanation: "Marie Curie won the 1903 Nobel Prize in Physics (with Pierre Curie and Henri Becquerel) and later the 1911 Nobel Prize in Chemistry.",
  },
  {
    id: "triv-13",
    format: "trivia",
    category: "sports",
    prompt: "How many players are on the court for one basketball team during standard play?",
    options: ["4", "5", "6", "7"],
    correctIndex: 1,
    explanation: "Each basketball team fields 5 players on the court at a time.",
  },
  {
    id: "triv-14",
    format: "trivia",
    category: "sports",
    prompt: "Which city hosted the first modern Olympic Games in 1896?",
    options: ["Paris", "London", "Athens", "Rome"],
    correctIndex: 2,
    explanation: "The inaugural modern Olympic Games took place in Athens, Greece, in April 1896.",
  },
];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getDuelQuestions(category: CategoryId, count = 5): Question[] {
  if (count <= 0) return [];
  const pool =
    category === "mixed"
      ? [...QUESTION_BANK]
      : QUESTION_BANK.filter((q) => q.category === category);

  const source = pool.length >= count ? pool : [...QUESTION_BANK];

  // For mixed mode, guarantee at least 1 of each signature format when possible
  if (category === "mixed") {
    const logic = source.filter((q) => q.format === "logic");
    const geopin = source.filter((q) => q.format === "geopin");
    const guess = source.filter((q) => q.format === "guess");
    const trivia = source.filter((q) => q.format === "trivia");

    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    const selected: Question[] = [];
    if (trivia.length) selected.push(pick(trivia));
    if (logic.length) selected.push(pick(logic));
    if (geopin.length) selected.push(pick(geopin));
    if (guess.length) selected.push(pick(guess));

    const remaining = shuffleArray(
      source.filter((q) => !selected.some((s) => s.id === q.id))
    );
    while (selected.length < count && remaining.length > 0) {
      selected.push(remaining.pop()!);
    }
    return shuffleArray(selected).slice(0, count);
  }

  return shuffleArray(source).slice(0, count);
}

export function getDailyChallengeQuestions(dateStr: string): Question[] {
  // Deterministic hash from YYYY-MM-DD so everyone worldwide gets the exact same 5 challenges
  let seed = 0;
  for (let i = 0; i < dateStr.length; i++) {
    seed = (seed * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  const byFormat = [
    QUESTION_BANK.filter((q) => q.format === "trivia"),
    QUESTION_BANK.filter((q) => q.format === "logic"),
    QUESTION_BANK.filter((q) => q.format === "geopin"),
    QUESTION_BANK.filter((q) => q.format === "guess"),
    QUESTION_BANK.filter((q) => q.format === "trivia"),
  ];

  const picked: Question[] = [];
  const used = new Set<string>();
  byFormat.forEach((group, idx) => {
    const candidates = group.filter((q) => !used.has(q.id));
    const list = candidates.length ? candidates : QUESTION_BANK;
    const item = list[(seed + idx * 7) % list.length];
    used.add(item.id);
    picked.push(item);
  });
  return picked;
}

export function haversineKm(
  [lon1, lat1]: [number, number],
  [lon2, lat2]: [number, number]
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  const clampedA = Math.min(1, Math.max(0, a));
  return Math.round(R * 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA)));
}
