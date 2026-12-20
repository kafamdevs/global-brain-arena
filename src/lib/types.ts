export type QuestionFormat = "trivia" | "logic" | "geopin" | "guess";

export type CategoryId =
  | "mixed"
  | "trivia"
  | "logic"
  | "geo"
  | "history"
  | "sports"
  | "math";

export interface Question {
  id: string;
  format: QuestionFormat;
  category: Exclude<CategoryId, "mixed">;
  prompt: string;
  /** Used by 'trivia' and 'logic' */
  options?: string[];
  correctIndex?: number;
  /** Optional visual sequence/diagram string for logic puzzles */
  visualCue?: string;
  /** Used by 'geopin': [longitude, latitude] */
  targetCoords?: [number, number];
  targetPlace?: string;
  /** Max km for full/partial credit */
  toleranceKm?: number;
  /** Used by 'guess' */
  targetValue?: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Shown after both players answer */
  explanation: string;
}

export interface HeadToHeadRecord {
  wins: number;
  losses: number;
  draws: number;
}

export interface CountryStats {
  code: string;
  /** ISO 3166-1 numeric string (e.g. "356" for India) matching world-atlas */
  isoNumeric: string;
  name: string;
  flag: string;
  region: "Americas" | "Europe" | "Asia" | "Oceania" | "Africa";
  rawElo: number;
  games: number;
  accuracy: number;
  topCategory: string;
  seasonTrophies: number;
  h2h: Record<string, HeadToHeadRecord>;
}

export interface UserProfile {
  name: string;
  countryCode: string;
  elo: number;
  streak: number;
  bestStreak: number;
  gamesPlayed: number;
  wins: number;
  badges: string[];
  categoryStats: Record<
    Exclude<CategoryId, "mixed">,
    { correct: number; total: number }
  >;
  dailyHistory: Record<
    string,
    {
      score: number;
      grid: ("hit" | "miss")[];
      completedAt: string;
    }
  >;
  recentMatches: {
    id: string;
    opponentName: string;
    opponentCountry: string;
    myScore: number;
    oppScore: number;
    result: "win" | "loss" | "draw";
    mode: string;
    eloDelta: number;
    playedAt: string;
  }[];
}

export interface MatchRecord {
  id: string;
  ownerId: string;
  opponentName: string;
  opponentCountry: string;
  myScore: number;
  oppScore: number;
  result: "win" | "loss" | "draw";
  mode: string;
  eloDelta: number;
  playedAt: string;
}

export interface DailyEntry {
  uid: string;
  dateStr: string;
  score: number;
  grid: ("hit" | "miss")[];
  countryCode: string;
  completedAt: string;
}

export interface PartyPlayer {
  uid: string;
  name: string;
  countryCode: string;
  flag: string;
  countryName: string;
  ready: boolean;
  joinedAt: string;
}

export interface PartyRoom {
  roomCode: string;
  hostId: string;
  hostName: string;
  category: CategoryId;
  status: "waiting" | "started";
  players: PartyPlayer[];
  createdAt: string;
  updatedAt: string;
}

