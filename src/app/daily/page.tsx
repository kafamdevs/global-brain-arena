"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  RotateCcw,
  Share2,
  Trophy,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { WorldMap } from "@/components/WorldMap";
import { ShareCardModal } from "@/components/ShareCardModal";
import { useFirebase } from "@/components/FirebaseProvider";
import { computeWeightedElo, INITIAL_COUNTRIES } from "@/lib/countries";
import { getDailyChallengeQuestions, haversineKm } from "@/lib/questions";
import {
  loadCountriesFromFirestore,
  loadProfileFromFirestore,
  recordDailyEntryToFirestore,
  syncCountryToFirestore,
  syncProfileToFirestore,
} from "@/lib/firestore-sync";
import {
  loadCountries,
  loadUserProfile,
  recordDailyResult,
  saveCountries,
} from "@/lib/storage";
import { CountryStats, Question } from "@/lib/types";

export default function DailyChallengePage() {
  const { user, isConfigured } = useFirebase();
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const questions = useMemo(
    () => getDailyChallengeQuestions(todayStr),
    [todayStr]
  );

  const [countries, setCountries] = useState<CountryStats[]>(INITIAL_COUNTRIES);
  const [myCountryCode, setMyCountryCode] = useState("IN");
  const [step, setStep] = useState(0);
  const [locked, setLocked] = useState(false);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [userPin, setUserPin] = useState<[number, number] | null>(null);
  const [guessVal, setGuessVal] = useState(1980);
  const [results, setResults] = useState<("hit" | "miss")[]>([]);
  const [alreadyDone, setAlreadyDone] = useState(false);
  const [isPractice, setIsPractice] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const lockingRef = useRef(false);

  useEffect(() => {
    setCountries(loadCountries());
    const p = loadUserProfile();
    setMyCountryCode(p.countryCode);
    const saved = p.dailyHistory[todayStr];
    if (saved) {
      setResults(saved.grid);
      setAlreadyDone(true);
    }

    if (!isConfigured) return;
    let cancelled = false;
    void (async () => {
      try {
        const remoteCountries = await loadCountriesFromFirestore();
        if (!cancelled && remoteCountries) {
          saveCountries(remoteCountries);
          setCountries(remoteCountries);
        }
        if (user) {
          const remoteProfile = await loadProfileFromFirestore(user.uid);
          if (!cancelled && remoteProfile) {
            setMyCountryCode(remoteProfile.countryCode);
            const remoteSaved = remoteProfile.dailyHistory[todayStr];
            if (remoteSaved) {
              setResults(remoteSaved.grid);
              setAlreadyDone(true);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load Firestore daily state:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [todayStr, isConfigured, user]);

  const currentQ = questions[step];
  const myCountry =
    INITIAL_COUNTRIES.find((c) => c.code === myCountryCode) ||
    INITIAL_COUNTRIES[3];

  useEffect(() => {
    if (!currentQ) return;
    lockingRef.current = false;
    setLocked(false);
    setSelectedOpt(null);
    setUserPin(null);
    if (
      currentQ.format === "guess" &&
      typeof currentQ.min === "number" &&
      typeof currentQ.max === "number"
    ) {
      setGuessVal(Math.round((currentQ.min + currentQ.max) / 2));
    }
  }, [step, currentQ]);

  const handleLock = (
    opt: number | null,
    pin: [number, number] | null,
    guess: number | null
  ) => {
    if (lockingRef.current || locked || !currentQ) return;
    lockingRef.current = true;
    setLocked(true);

    let hit = false;
    if (currentQ.format === "trivia" || currentQ.format === "logic") {
      hit = opt !== null && opt === currentQ.correctIndex;
    } else if (currentQ.format === "geopin" && currentQ.targetCoords && pin) {
      hit =
        haversineKm(pin, currentQ.targetCoords) <=
        (currentQ.toleranceKm ?? 1400);
    } else if (
      currentQ.format === "guess" &&
      typeof currentQ.targetValue === "number" &&
      guess !== null
    ) {
      const span = (currentQ.max ?? 100) - (currentQ.min ?? 0);
      hit = Math.abs(guess - currentQ.targetValue) <= span * 0.12;
    }

    const updated = [...results, hit ? "hit" : "miss"] as ("hit" | "miss")[];
    setResults(updated);

    if (!isPractice && step + 1 === questions.length) {
      const categoryResults = updated.map((r, i) => ({
        category: questions[i].category,
        correct: r === "hit",
      }));
      const dailyScore = updated.filter((r) => r === "hit").length;
      const res = recordDailyResult({
        dateStr: todayStr,
        score: dailyScore,
        grid: updated,
        categoryResults,
      });
      setCountries(res.countries);
      window.dispatchEvent(new Event("gba-profile-updated"));

      if (user && isConfigured) {
        const updatedCountry = res.countries.find(
          (c) => c.code === res.profile.countryCode
        );
        void syncProfileToFirestore(user.uid, res.profile).catch(console.error);
        if (updatedCountry) {
          const countryEloDelta =
            dailyScore >= 4 ? 1 : dailyScore <= 1 ? -1 : 0;
          void syncCountryToFirestore(updatedCountry, countryEloDelta).catch(
            console.error
          );
        }
        void recordDailyEntryToFirestore(user.uid, todayStr, {
          uid: user.uid,
          dateStr: todayStr,
          score: dailyScore,
          grid: updated,
          countryCode: res.profile.countryCode,
          completedAt: new Date().toISOString(),
        }).catch(console.error);
      }
    }
  };

  const handleStartPractice = () => {
    lockingRef.current = false;
    setIsPractice(true);
    setAlreadyDone(false);
    setShowReview(false);
    setStep(0);
    setResults([]);
    setLocked(false);
    setSelectedOpt(null);
    setUserPin(null);
  };

  const topCountry = useMemo(() => {
    return [...countries].sort(
      (a, b) =>
        computeWeightedElo(b.rawElo, b.games) -
        computeWeightedElo(a.rawElo, a.games)
    )[0];
  }, [countries]);

  const formatCorrectAnswer = (q: Question): string => {
    if (q.format === "trivia" || q.format === "logic") {
      return q.options?.[q.correctIndex ?? 0] ?? "";
    }
    if (q.format === "geopin") {
      return q.targetPlace ?? "";
    }
    if (q.format === "guess" && typeof q.targetValue === "number") {
      return `${q.targetValue.toLocaleString()}${q.unit ? ` ${q.unit}` : ""}`;
    }
    return "";
  };

  const score = results.filter((r) => r === "hit").length;
  const emojiGrid = results.map((r) => (r === "hit" ? "🟩" : "🟥")).join("");
  const shareText = `NationIQ Daily (${todayStr})\n${myCountry.flag} ${myCountry.name}: ${score}/5\n${emojiGrid}`;

  return (
    <div className="min-h-screen pb-16">
      <Navbar onCountryChange={(c) => setMyCountryCode(c)} />

      <main className="mx-auto max-w-3xl px-4 pt-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#181a2a] bg-[#00b894] px-3 py-1 text-xs font-black text-white">
              <Calendar className="h-3.5 w-3.5" />
              <span>Daily World Seed · {todayStr}</span>
            </div>
            <h1 className="mt-2 text-2xl font-black text-[#181a2a] sm:text-3xl">
              One World. Five Challenges.
            </h1>
          </div>
          <div className="atlas-card-sm rounded-2xl bg-[#ffd23f] px-4 py-2 text-right">
            <div className="text-[10px] font-black uppercase text-[#181a2a]/70">
              Today’s Leader
            </div>
            <div className="text-sm font-black text-[#181a2a]">
              {topCountry.flag} {topCountry.name} (
              {computeWeightedElo(topCountry.rawElo, topCountry.games)} Elo)
            </div>
          </div>
        </div>

        {isPractice && !(alreadyDone || (results.length === questions.length && !locked)) && (
          <div className="mb-4 rounded-2xl border-2 border-[#181a2a] bg-[#eef2ff] px-4 py-2.5 text-center text-xs font-black text-[#3b5bdb]">
            Practice Mode — stats &amp; daily grid will not be overwritten
          </div>
        )}

        {alreadyDone || (results.length === questions.length && !locked) ? (
          <div className="atlas-card rounded-3xl p-8 text-center">
            <Trophy className="mx-auto h-12 w-12 text-[#ff5a36]" />
            <h2 className="mt-3 text-2xl font-black text-[#181a2a]">
              {isPractice ? "Practice Replay Complete!" : "Daily Challenge Complete!"}
            </h2>
            <p className="mt-1 text-sm font-semibold text-[#5a607a]">
              You scored{" "}
              <strong className="text-[#007a5e]">{score} / 5</strong> for{" "}
              {myCountry.flag} {myCountry.name}
            </p>

            <div className="my-6 flex justify-center gap-2">
              {results.map((r, i) => (
                <div
                  key={i}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#181a2a] text-lg font-black ${
                    r === "hit"
                      ? "bg-[#00b894] text-white"
                      : "bg-[#ff5a36] text-white"
                  }`}
                >
                  {r === "hit" ? "✓" : "✕"}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setShareOpen(true)}
                className="atlas-btn inline-flex items-center gap-2 rounded-2xl bg-[#ffd23f] px-5 py-3 text-sm font-black text-[#181a2a]"
              >
                <Share2 className="h-4 w-4" />
                <span>Share Daily Grid</span>
              </button>
              <button
                onClick={() => setShowReview((v) => !v)}
                className="atlas-btn inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#181a2a]"
              >
                <BookOpen className="h-4 w-4 text-[#3b5bdb]" />
                <span>
                  {showReview
                    ? "Hide Answers"
                    : "Review Answers & Explanations"}
                </span>
              </button>
              <button
                onClick={handleStartPractice}
                className="atlas-btn inline-flex items-center gap-2 rounded-2xl bg-[#eef2ff] px-5 py-3 text-sm font-extrabold text-[#3b5bdb]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Practice Replay</span>
              </button>
            </div>

            {showReview && (
              <div className="mt-6 space-y-3 text-left">
                <div className="text-xs font-black uppercase tracking-wider text-[#5a607a]">
                  Answers &amp; Explanations
                </div>
                {questions.map((q, idx) => {
                  const hit = results[idx] === "hit";
                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="mr-2 rounded-md border border-[#181a2a] bg-[#ffd23f] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#181a2a]">
                            {q.format}
                          </span>
                          <span className="text-sm font-black text-[#181a2a]">
                            {q.prompt}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg border border-[#181a2a] px-2 py-0.5 text-[11px] font-black uppercase ${
                            hit
                              ? "bg-[#00b894] text-white"
                              : "bg-[#ff5a36] text-white"
                          }`}
                        >
                          {hit ? "Hit" : "Miss"}
                        </span>
                      </div>
                      <div className="mt-2 text-xs font-extrabold text-[#007a5e]">
                        Answer: {formatCorrectAnswer(q)}
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#5a607a]">
                        {q.explanation}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <ShareCardModal
              open={shareOpen}
              onClose={() => setShareOpen(false)}
              title={`Daily Challenge · ${todayStr}`}
              subtitle="Same 5 puzzles worldwide"
              shareText={shareText}
              myFlag={myCountry.flag}
              myCountryName={myCountry.name}
              myScore={score}
              grid={results}
            />
          </div>
        ) : currentQ ? (
          <div className="atlas-card rounded-3xl p-6">
            <div className="mb-4 flex items-center justify-between text-xs font-black text-[#5a607a]">
              <span>
                CHALLENGE {step + 1} OF {questions.length}
              </span>
              <span className="rounded-full border border-[#181a2a] bg-[#e8f3ff] px-2.5 py-0.5 uppercase text-[#3b5bdb]">
                {currentQ.format}
              </span>
            </div>

            <h2 className="text-xl font-black text-[#181a2a]">
              {currentQ.prompt}
            </h2>

            {currentQ.visualCue && (
              <div className="mt-4 rounded-2xl border-2 border-[#181a2a] bg-[#faf6ee] p-4 text-center font-mono text-xl font-black text-[#181a2a]">
                {currentQ.visualCue}
              </div>
            )}

            <div className="mt-5">
              {(currentQ.format === "trivia" || currentQ.format === "logic") && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {currentQ.options?.map((opt, idx) => {
                    const isSel = selectedOpt === idx;
                    const isCorr = idx === currentQ.correctIndex;
                    let cls = "bg-white text-[#181a2a] hover:bg-[#fff9e6]";
                    if (locked) {
                      cls = isCorr
                        ? "bg-[#00b894] text-white"
                        : isSel
                        ? "bg-[#ff5a36] text-white"
                        : "bg-[#f2eadc] text-[#5a607a] opacity-60";
                    }
                    return (
                      <button
                        key={idx}
                        disabled={locked}
                        onClick={() => {
                          setSelectedOpt(idx);
                          handleLock(idx, null, null);
                        }}
                        className={`atlas-btn rounded-2xl p-4 text-left font-extrabold ${cls}`}
                      >
                        {opt}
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
                    targetPin={locked ? currentQ.targetCoords ?? null : null}
                    onPinDrop={(c) => setUserPin(c)}
                    disabled={locked}
                  />
                  {!locked ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#5a607a]">
                        {userPin
                          ? `Pin placed at ${userPin[1].toFixed(1)}°, ${userPin[0].toFixed(1)}°`
                          : "Tap anywhere on the map to drop your pin"}
                      </span>
                      <button
                        disabled={!userPin}
                        onClick={() => handleLock(null, userPin, null)}
                        className="atlas-btn rounded-xl bg-[#ffd23f] px-5 py-2 text-sm font-black text-[#181a2a]"
                      >
                        Lock In Pin
                      </button>
                    </div>
                  ) : (
                    userPin &&
                    currentQ.targetCoords && (
                      <div className="text-xs font-bold text-[#3b5bdb]">
                        Your pin was{" "}
                        {haversineKm(userPin, currentQ.targetCoords).toLocaleString()}{" "}
                        km from {currentQ.targetPlace}
                      </div>
                    )
                  )}
                </div>
              )}

              {currentQ.format === "guess" && (
                <div className="rounded-2xl border-2 border-[#181a2a] bg-[#faf6ee] p-5">
                  <div className="mb-2 text-2xl font-black text-[#3b5bdb]">
                    {guessVal.toLocaleString()} {currentQ.unit}
                  </div>
                  <input
                    type="range"
                    disabled={locked}
                    min={currentQ.min ?? 0}
                    max={currentQ.max ?? 100}
                    step={currentQ.step ?? 1}
                    value={guessVal}
                    onChange={(e) => setGuessVal(Number(e.target.value))}
                    className="w-full accent-[#ff5a36]"
                  />
                  <div className="mt-1 flex justify-between text-xs font-bold text-[#5a607a]">
                    <span>
                      {(currentQ.min ?? 0).toLocaleString()}
                      {currentQ.unit ? ` ${currentQ.unit}` : ""}
                    </span>
                    <span>
                      {(currentQ.max ?? 100).toLocaleString()}
                      {currentQ.unit ? ` ${currentQ.unit}` : ""}
                    </span>
                  </div>
                  {!locked && (
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => handleLock(null, null, guessVal)}
                        className="atlas-btn rounded-xl bg-[#ffd23f] px-5 py-2 text-sm font-black text-[#181a2a]"
                      >
                        Lock In Estimate
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {locked && (
              <div className="mt-5 flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#181a2a] bg-[#faf6ee] p-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-2.5">
                  {results[results.length - 1] === "hit" ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#00b894]" />
                  ) : (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#ff5a36]" />
                  )}
                  <p className="text-xs font-semibold text-[#5a607a]">
                    {currentQ.explanation}
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (step + 1 < questions.length) {
                      setStep((s) => s + 1);
                    } else {
                      setAlreadyDone(true);
                    }
                  }}
                  className="atlas-btn flex shrink-0 items-center gap-1.5 rounded-xl bg-[#ffd23f] px-4 py-2 text-sm font-black text-[#181a2a]"
                >
                  <span>
                    {step + 1 < questions.length ? "Next" : "View Grid"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
}
