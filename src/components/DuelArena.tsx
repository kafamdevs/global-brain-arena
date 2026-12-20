"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  HelpCircle,
  RotateCcw,
  Share2,
  Sparkles,
  Swords,
  XCircle,
} from "lucide-react";
import { INITIAL_COUNTRIES } from "@/lib/countries";
import { getDuelQuestions, haversineKm } from "@/lib/questions";
import { loadUserProfile, recordMatchResult } from "@/lib/storage";
import {
  recordMatchToFirestore,
  syncCountryToFirestore,
  syncProfileToFirestore,
} from "@/lib/firestore-sync";
import { CategoryId, CountryStats, Question } from "@/lib/types";
import { useFirebase } from "./FirebaseProvider";
import { WorldMap } from "./WorldMap";
import { ShareCardModal } from "./ShareCardModal";

interface DuelArenaProps {
  category: CategoryId;
  rivalCode?: string | null;
  isFriendMode?: boolean;
  onExit: () => void;
}

const OPPONENT_HANDLES = [
  "AtlasRunner",
  "QuantumFox",
  "GeoNinja",
  "LogicVortex",
  "ChronoAce",
  "MapMaster99",
  "TriviaTitan",
  "NeuralSpark",
];

export function DuelArena({
  category,
  rivalCode,
  isFriendMode = false,
  onExit,
}: DuelArenaProps) {
  const { user, isConfigured } = useFirebase();
  const [phase, setPhase] = useState<"matching" | "playing" | "summary">(
    "matching"
  );
  const [myCountry, setMyCountry] = useState<CountryStats>(INITIAL_COUNTRIES[3]);
  const [opponent, setOpponent] = useState<{
    name: string;
    country: CountryStats;
  } | null>(null);

  const questions = useMemo(() => getDuelQuestions(category, 5), [category]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(14);
  const [roundLocked, setRoundLocked] = useState(false);

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [userPin, setUserPin] = useState<[number, number] | null>(null);
  const [guessValue, setGuessValue] = useState<number>(0);

  const [myScore, setMyScore] = useState(0);
  const [oppScore, setOppScore] = useState(0);
  const [roundHistory, setRoundHistory] = useState<
    {
      question: Question;
      myHit: boolean;
      oppHit: boolean;
      detail: string;
    }[]
  >([]);
  const [eloDelta, setEloDelta] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  const currentQ = questions[roundIdx];
  const recordedRef = useRef(false);
  const lockingRef = useRef(false);

  useEffect(() => {
    const profile = loadUserProfile();
    const mine =
      INITIAL_COUNTRIES.find((c) => c.code === profile.countryCode) ||
      INITIAL_COUNTRIES[3];
    setMyCountry(mine);

    const pool = INITIAL_COUNTRIES.filter((c) => c.code !== mine.code);
    const pickedCountry =
      (rivalCode && pool.find((c) => c.code === rivalCode)) ||
      pool[Math.floor(Math.random() * pool.length)];

    const handle = isFriendMode
      ? "Friend Challenger"
      : OPPONENT_HANDLES[Math.floor(Math.random() * OPPONENT_HANDLES.length)];

    const timer = setTimeout(() => {
      setOpponent({ name: handle, country: pickedCountry });
      setPhase("playing");
    }, 1100);

    return () => clearTimeout(timer);
  }, [rivalCode, isFriendMode]);

  useEffect(() => {
    if (!currentQ) return;
    lockingRef.current = false;
    setTimeLeft(currentQ.format === "geopin" ? 16 : 12);
    setRoundLocked(false);
    setSelectedOption(null);
    setUserPin(null);
    if (
      currentQ.format === "guess" &&
      typeof currentQ.min === "number" &&
      typeof currentQ.max === "number"
    ) {
      setGuessValue(Math.round((currentQ.min + currentQ.max) / 2));
    }
  }, [roundIdx, currentQ]);

  useEffect(() => {
    if (phase !== "playing" || roundLocked) return;
    if (timeLeft <= 0) {
      lockRound(null, null, null);
      return;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundLocked, timeLeft]);

  const lockRound = (
    optIdx: number | null,
    pin: [number, number] | null,
    guess: number | null
  ) => {
    if (lockingRef.current || roundLocked || !currentQ) return;
    lockingRef.current = true;
    setRoundLocked(true);

    let myHit = false;
    let oppHit = Math.random() < 0.64;
    let detail = "";

    if (currentQ.format === "trivia" || currentQ.format === "logic") {
      myHit = optIdx !== null && optIdx === currentQ.correctIndex;
      const correctText = currentQ.options?.[currentQ.correctIndex ?? 0] ?? "";
      detail = myHit
        ? `Correct! (${correctText})`
        : optIdx === null
        ? `Time up! Answer: ${correctText}`
        : `Answer: ${correctText}`;
    } else if (currentQ.format === "geopin" && currentQ.targetCoords) {
      const dist = pin ? haversineKm(pin, currentQ.targetCoords) : 99999;
      const oppDist = Math.round(300 + Math.random() * 2400);
      const tol = currentQ.toleranceKm ?? 1200;
      myHit = pin !== null && (dist <= tol || dist < oppDist);
      oppHit = !myHit && oppDist <= tol * 1.4;
      detail = pin
        ? `Your pin was ${dist.toLocaleString()} km from ${currentQ.targetPlace} (Opponent: ${oppDist.toLocaleString()} km)`
        : `No pin dropped! Target: ${currentQ.targetPlace}`;
    } else if (
      currentQ.format === "guess" &&
      typeof currentQ.targetValue === "number"
    ) {
      const target = currentQ.targetValue;
      const myDiff =
        guess !== null ? Math.abs(guess - target) : Number.MAX_SAFE_INTEGER;
      const span = (currentQ.max ?? 100) - (currentQ.min ?? 0);
      const oppGuess = Math.round(
        target + (Math.random() - 0.5) * span * 0.25
      );
      const oppDiff = Math.abs(oppGuess - target);
      myHit = guess !== null && myDiff <= oppDiff;
      oppHit = oppDiff < myDiff;
      detail = `Target: ${target}${currentQ.unit ? ` ${currentQ.unit}` : ""} · Your guess: ${
        guess ?? "—"
      } · Opponent: ${oppGuess}`;
    }

    if (myHit) setMyScore((s) => s + 1);
    if (oppHit) setOppScore((s) => s + 1);

    setRoundHistory((prev) => [
      ...prev,
      { question: currentQ, myHit, oppHit, detail },
    ]);
  };

  const handleNextRound = () => {
    if (roundIdx + 1 < questions.length) {
      setRoundIdx((i) => i + 1);
    } else {
      if (!recordedRef.current && opponent) {
        recordedRef.current = true;
        const res = recordMatchResult({
          opponentName: opponent.name,
          opponentCountryCode: opponent.country.code,
          myScore,
          oppScore,
          mode: category,
          categoryResults: roundHistory.map((r) => ({
            category: r.question.category,
            correct: r.myHit,
          })),
        });
        setEloDelta(res.eloDelta);
        window.dispatchEvent(new Event("gba-profile-updated"));

        if (user && isConfigured) {
          const latestMatch = res.profile.recentMatches[0];
          const updatedCountry = res.countries.find(
            (c) => c.code === res.profile.countryCode
          );
          void syncProfileToFirestore(user.uid, res.profile).catch(console.error);
          if (updatedCountry) {
            const countryEloDelta =
              myScore > oppScore ? 1 : myScore < oppScore ? -1 : 0;
            void syncCountryToFirestore(updatedCountry, countryEloDelta).catch(
              console.error
            );
          }
          if (latestMatch) {
            void recordMatchToFirestore(user.uid, {
              ...latestMatch,
              ownerId: user.uid,
            }).catch(console.error);
          }
        }
      }
      setPhase("summary");
    }
  };

  if (phase === "matching") {
    return (
      <div className="atlas-card mx-auto flex max-w-2xl flex-col items-center justify-center rounded-3xl p-12 text-center">
        <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
          <div className="absolute inset-0 animate-ping rounded-full bg-[#ffd23f]/60" />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-[3px] border-[#181a2a] bg-[#ffd23f] text-4xl shadow-[0_4px_0_#181a2a]">
            {myCountry.flag}
          </div>
        </div>
        <h2 className="text-2xl font-black text-[#181a2a]">
          {isFriendMode
            ? "Opening Friend Match..."
            : rivalCode
            ? `Challenging ${rivalCode}...`
            : "Matching You With a Global Rival..."}
        </h2>
        <p className="mt-2 text-sm font-semibold text-[#5a607a]">
          Flying the flag for{" "}
          <span className="font-black text-[#3b5bdb]">{myCountry.name}</span> in{" "}
          <span className="uppercase text-[#ff5a36]">{category}</span> mode
        </p>
      </div>
    );
  }

  if (phase === "summary" && opponent) {
    const won = myScore > oppScore;
    const draw = myScore === oppScore;
    const shareText = `${myCountry.flag} ${myCountry.name} ${myScore}–${oppScore} ${opponent.country.flag} ${opponent.country.name}\nI played a 4-format Brain Duel on NationIQ!\nMode: ${category.toUpperCase()} | Elo: ${
      eloDelta >= 0 ? `+${eloDelta}` : eloDelta
    }`;

    return (
      <div className="atlas-card mx-auto max-w-2xl rounded-3xl p-6 sm:p-8">
        <div className="text-center">
          <div
            className={`inline-flex items-center gap-2 rounded-full border-2 border-[#181a2a] px-4 py-1 text-xs font-black uppercase tracking-wider ${
              won
                ? "bg-[#00b894] text-white"
                : draw
                ? "bg-[#ffd23f] text-[#181a2a]"
                : "bg-[#ff5a36] text-white"
            }`}
          >
            <Award className="h-4 w-4" />
            <span>
              {won
                ? "Victory for " + myCountry.name
                : draw
                ? "Draw Match"
                : "Close Defeat"}
            </span>
          </div>

          <div className="mt-6 flex items-center justify-center gap-6">
            <div>
              <div className="text-5xl">{myCountry.flag}</div>
              <div className="mt-2 text-sm font-black text-[#181a2a]">You</div>
              <div className="text-xs font-semibold text-[#5a607a]">
                {myCountry.name}
              </div>
            </div>

            <div className="rounded-2xl border-[2.5px] border-[#181a2a] bg-[#ffd23f] px-6 py-3 text-4xl font-black text-[#181a2a] shadow-[0_4px_0_#181a2a]">
              {myScore} – {oppScore}
            </div>

            <div>
              <div className="text-5xl">{opponent.country.flag}</div>
              <div className="mt-2 text-sm font-black text-[#181a2a]">
                {opponent.name}
              </div>
              <div className="text-xs font-semibold text-[#5a607a]">
                {opponent.country.name}
              </div>
            </div>
          </div>

          <div className="mt-5 inline-flex items-center gap-2 rounded-xl border-2 border-[#181a2a] bg-[#faf6ee] px-3.5 py-1.5 text-sm font-extrabold text-[#181a2a]">
            <span className="text-[#3b5bdb]">
              Personal Elo: {eloDelta >= 0 ? `+${eloDelta}` : eloDelta}
            </span>
            <span className="text-[#5a607a]">•</span>
            <span className="text-[#007a5e]">Country Elo updated</span>
          </div>
        </div>

        <div className="mt-6 space-y-2.5">
          <div className="text-xs font-black uppercase tracking-wider text-[#5a607a]">
            Round Breakdown & Explanations
          </div>
          {roundHistory.map((item, idx) => (
            <div
              key={idx}
              className="rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-3.5 text-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="mr-2 rounded-md border border-[#181a2a] bg-[#ffd23f] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#181a2a]">
                    {item.question.format}
                  </span>
                  <span className="font-bold text-[#181a2a]">
                    {item.question.prompt}
                  </span>
                </div>
                {item.myHit ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#00b894]" />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0 text-[#ff5a36]" />
                )}
              </div>
              <p className="mt-1 text-xs font-medium text-[#5a607a]">
                {item.question.explanation}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            onClick={() => setShareOpen(true)}
            className="atlas-btn flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#ffd23f] px-5 py-3 text-sm font-black text-[#181a2a]"
          >
            <Share2 className="h-4 w-4" />
            <span>Share Passport Card</span>
          </button>
          <button
            onClick={onExit}
            className="atlas-btn flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#181a2a]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Back to Arena</span>
          </button>
        </div>

        <ShareCardModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          title={
            won
              ? "Global Duel Victory!"
              : draw
              ? "Close Tie!"
              : "Hard-Fought Duel"
          }
          subtitle={`${category.toUpperCase()} · 5-Round Multi-Format`}
          shareText={shareText}
          myFlag={myCountry.flag}
          myCountryName={myCountry.name}
          myScore={myScore}
          oppFlag={opponent.country.flag}
          oppCountryName={opponent.country.name}
          oppScore={oppScore}
          grid={roundHistory.map((r) => (r.myHit ? "hit" : "miss"))}
          eloDelta={eloDelta}
        />
      </div>
    );
  }

  if (!opponent || !currentQ) return null;

  const formatLabel: Record<Question["format"], string> = {
    trivia: "Classic Trivia",
    logic: "Logic & Pattern IQ",
    geopin: "Geo-Pin Map",
    guess: "Closest Guess",
  };

  const lastRound = roundHistory[roundHistory.length - 1];

  return (
    <div className="atlas-card mx-auto max-w-3xl rounded-3xl p-5 sm:p-7">
      {/* Match Scoreboard Header */}
      <div className="flex items-center justify-between gap-4 border-b-2 border-[#181a2a]/15 pb-4">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{myCountry.flag}</span>
          <div>
            <div className="text-[11px] font-black uppercase text-[#3b5bdb]">
              YOU
            </div>
            <div className="text-sm font-extrabold text-[#181a2a]">
              {myCountry.name}
            </div>
          </div>
          <div className="ml-2 rounded-xl border-2 border-[#181a2a] bg-[#ffd23f] px-3 py-1 text-xl font-black text-[#181a2a]">
            {myScore}
          </div>
        </div>

        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1.5 rounded-full border-2 border-[#181a2a] bg-[#faf6ee] px-3 py-0.5 text-xs font-black text-[#181a2a]">
            <Swords className="h-3.5 w-3.5 text-[#ff5a36]" />
            <span>
              {roundIdx + 1} / {questions.length}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-xs font-extrabold text-[#5a607a]">
            <Clock className="h-3.5 w-3.5 text-[#ff5a36]" />
            <span>{timeLeft}s</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="mr-2 rounded-xl border-2 border-[#181a2a] bg-[#f2eadc] px-3 py-1 text-xl font-black text-[#181a2a]">
            {oppScore}
          </div>
          <div className="text-right">
            <div className="text-[11px] font-black uppercase text-[#ff5a36]">
              {opponent.name}
            </div>
            <div className="text-sm font-extrabold text-[#181a2a]">
              {opponent.country.name}
            </div>
          </div>
          <span className="text-3xl">{opponent.country.flag}</span>
        </div>
      </div>

      {/* Timer Bar */}
      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full border-2 border-[#181a2a] bg-[#f2eadc]">
        <div
          className={`h-full transition-all duration-1000 ${
            timeLeft <= 4 ? "bg-[#ff5a36]" : "bg-[#00b894]"
          }`}
          style={{
            width: `${
              (timeLeft / (currentQ.format === "geopin" ? 16 : 12)) * 100
            }%`,
          }}
        />
      </div>

      {/* Question Prompt */}
      <div className="mt-6">
        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#181a2a] bg-[#e8f3ff] px-3 py-0.5 text-xs font-black text-[#3b5bdb]">
            {currentQ.format === "geopin" ? (
              <Compass className="h-3.5 w-3.5" />
            ) : currentQ.format === "logic" ? (
              <Sparkles className="h-3.5 w-3.5" />
            ) : (
              <HelpCircle className="h-3.5 w-3.5" />
            )}
            {formatLabel[currentQ.format]}
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-[#5a607a]">
            {currentQ.category}
          </span>
        </div>

        <h2 className="text-xl font-black text-[#181a2a] sm:text-2xl">
          {currentQ.prompt}
        </h2>

        {currentQ.visualCue && (
          <div className="mt-4 rounded-2xl border-2 border-[#181a2a] bg-[#faf6ee] p-5 text-center font-mono text-xl font-black tracking-wider text-[#181a2a] sm:text-2xl">
            {currentQ.visualCue}
          </div>
        )}
      </div>

      {/* Interactive Answer Area */}
      <div className="mt-6">
        {(currentQ.format === "trivia" || currentQ.format === "logic") && (
          <div className="grid gap-3 sm:grid-cols-2">
            {currentQ.options?.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === currentQ.correctIndex;
              let btnStyle = "bg-white text-[#181a2a] hover:bg-[#fff9e6]";
              if (roundLocked) {
                if (isCorrect) {
                  btnStyle = "bg-[#00b894] text-white";
                } else if (isSelected) {
                  btnStyle = "bg-[#ff5a36] text-white";
                } else {
                  btnStyle = "bg-[#f2eadc] text-[#5a607a] opacity-60";
                }
              }

              return (
                <button
                  key={idx}
                  disabled={roundLocked}
                  onClick={() => {
                    setSelectedOption(idx);
                    lockRound(idx, null, null);
                  }}
                  className={`atlas-btn flex items-center gap-3 rounded-2xl p-4 text-left text-base font-extrabold ${btnStyle}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#181a2a] bg-[#ffd23f] text-xs font-black text-[#181a2a]">
                    {idx + 1}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {currentQ.format === "geopin" && (
          <div className="space-y-3">
            <WorldMap
              pinMode
              userPin={userPin}
              targetPin={roundLocked ? currentQ.targetCoords ?? null : null}
              onPinDrop={(coords) => setUserPin(coords)}
              disabled={roundLocked}
            />
            {!roundLocked && (
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#5a607a]">
                  {userPin
                    ? `Pin placed at ${userPin[1].toFixed(1)}°, ${userPin[0].toFixed(1)}°`
                    : "Tap anywhere on the map to drop your pin"}
                </span>
                <button
                  disabled={!userPin}
                  onClick={() => lockRound(null, userPin, null)}
                  className="atlas-btn rounded-xl bg-[#ffd23f] px-5 py-2 text-sm font-black text-[#181a2a]"
                >
                  Lock In Pin
                </button>
              </div>
            )}
          </div>
        )}

        {currentQ.format === "guess" && (
          <div className="rounded-2xl border-2 border-[#181a2a] bg-[#faf6ee] p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[#5a607a]">
                Your Estimate
              </span>
              <span className="text-3xl font-black text-[#3b5bdb]">
                {guessValue.toLocaleString()} {currentQ.unit}
              </span>
            </div>
            <input
              type="range"
              disabled={roundLocked}
              min={currentQ.min ?? 0}
              max={currentQ.max ?? 100}
              step={currentQ.step ?? 1}
              value={guessValue}
              onChange={(e) => setGuessValue(Number(e.target.value))}
              className="w-full accent-[#ff5a36]"
            />
            <div className="mt-1 flex justify-between text-xs font-bold text-[#5a607a]">
              <span>{currentQ.min}</span>
              <span>{currentQ.max}</span>
            </div>
            {!roundLocked && (
              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => lockRound(null, null, guessValue)}
                  className="atlas-btn rounded-xl bg-[#ffd23f] px-5 py-2 text-sm font-black text-[#181a2a]"
                >
                  Lock In Guess
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Post-Round Micro-Explanation */}
      {roundLocked && lastRound && (
        <div className="mt-6 rounded-2xl border-2 border-[#181a2a] bg-[#faf6ee] p-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div
                className={`text-sm font-black ${
                  lastRound.myHit ? "text-[#007a5e]" : "text-[#ff5a36]"
                }`}
              >
                {lastRound.detail}
              </div>
              <p className="mt-1 text-xs font-semibold text-[#5a607a]">
                <span className="font-black text-[#3b5bdb]">Why? </span>
                {currentQ.explanation}
              </p>
            </div>
            <button
              onClick={handleNextRound}
              className="atlas-btn flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ffd23f] px-5 py-2.5 text-sm font-black text-[#181a2a]"
            >
              <span>
                {roundIdx + 1 < questions.length
                  ? "Next Round"
                  : "See Results"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
