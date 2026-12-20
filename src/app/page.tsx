"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calendar,
  Compass,
  Copy,
  Flame,
  Globe2,
  Scale,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { WorldMap } from "@/components/WorldMap";
import { DuelArena } from "@/components/DuelArena";
import { useFirebase } from "@/components/FirebaseProvider";
import {
  computeWeightedElo,
  INITIAL_COUNTRIES,
  LIVE_TICKER_EVENTS,
} from "@/lib/countries";
import {
  loadCountriesFromFirestore,
  loadProfileFromFirestore,
} from "@/lib/firestore-sync";
import { loadCountries, loadUserProfile, saveCountries } from "@/lib/storage";
import { CategoryId, CountryStats } from "@/lib/types";

const CATEGORIES: {
  id: CategoryId;
  label: string;
  desc: string;
  emoji: string;
}[] = [
  { id: "mixed", label: "Mixed Brain Duel", desc: "All 4 formats", emoji: "⚡" },
  { id: "logic", label: "Logic & IQ", desc: "Pattern puzzles", emoji: "🧩" },
  { id: "geo", label: "Geo-Pin", desc: "Map pinpointing", emoji: "📍" },
  { id: "history", label: "History", desc: "Timelines & eras", emoji: "🏛️" },
  { id: "sports", label: "Sports", desc: "World records", emoji: "🏆" },
  { id: "math", label: "Math", desc: "Speed arithmetic", emoji: "🔢" },
];

function ChallengeParamSync({
  onChallenge,
}: {
  onChallenge: (code: string) => void;
}) {
  const searchParams = useSearchParams();
  const appliedRef = useRef(false);

  useEffect(() => {
    if (appliedRef.current) return;
    const raw = searchParams.get("challenge")?.trim();
    if (!raw) return;
    const matched = INITIAL_COUNTRIES.find(
      (c) => c.code.toLowerCase() === raw.toLowerCase()
    );
    if (matched) {
      appliedRef.current = true;
      onChallenge(matched.code);
    }
  }, [searchParams, onChallenge]);

  return null;
}

export default function HomePage() {
  const { user, isConfigured } = useFirebase();
  const [countries, setCountries] = useState<CountryStats[]>(INITIAL_COUNTRIES);
  const [myCountryCode, setMyCountryCode] = useState("IN");
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("mixed");
  const [useWeightedElo, setUseWeightedElo] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [dossierCountryCode, setDossierCountryCode] = useState<string | null>(
    null
  );
  const [h2hSearch, setH2hSearch] = useState("");

  const [duelConfig, setDuelConfig] = useState<{
    active: boolean;
    rivalCode?: string | null;
    isFriend?: boolean;
  }>({ active: false });

  const [friendCopied, setFriendCopied] = useState(false);
  const friendCopyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  useEffect(() => {
    return () => {
      if (friendCopyTimeoutRef.current) {
        clearTimeout(friendCopyTimeoutRef.current);
      }
    };
  }, []);

  const dossierCountry = useMemo(
    () => countries.find((c) => c.code === dossierCountryCode) ?? null,
    [countries, dossierCountryCode]
  );

  useEffect(() => {
    setCountries(loadCountries());
    setMyCountryCode(loadUserProfile().countryCode);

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
          }
        }
      } catch (err) {
        console.error("Failed to load Firestore arena data:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [duelConfig.active, isConfigured, user]);

  const rankedCountries = useMemo(() => {
    return [...countries].sort((a, b) => {
      const eloA = useWeightedElo
        ? computeWeightedElo(a.rawElo, a.games)
        : a.rawElo;
      const eloB = useWeightedElo
        ? computeWeightedElo(b.rawElo, b.games)
        : b.rawElo;
      return eloB - eloA;
    });
  }, [countries, useWeightedElo]);

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rankedCountries;
    return rankedCountries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q)
    );
  }, [rankedCountries, searchQuery]);

  const myCountry =
    countries.find((c) => c.code === myCountryCode) || INITIAL_COUNTRIES[3];

  const handleCopyFriendLink = async () => {
    const url = `${window.location.origin}/?challenge=${myCountry.code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        // Ignore clipboard errors in restricted contexts
      }
    }
    setFriendCopied(true);
    if (friendCopyTimeoutRef.current) {
      clearTimeout(friendCopyTimeoutRef.current);
    }
    friendCopyTimeoutRef.current = setTimeout(() => {
      setFriendCopied(false);
      friendCopyTimeoutRef.current = null;
    }, 2000);
    setDuelConfig({ active: true, isFriend: true });
  };

  return (
    <div className="min-h-screen pb-16">
      <Suspense fallback={null}>
        <ChallengeParamSync
          onChallenge={(code) =>
            setDuelConfig({ active: true, rivalCode: code, isFriend: true })
          }
        />
      </Suspense>
      <Navbar
        onCountryChange={(code) => {
          setMyCountryCode(code);
        }}
      />

      {/* Live Rivalry Ticker */}
      <div className="overflow-hidden border-b-2 border-[#181a2a] bg-[#181a2a] py-2 text-white">
        <div className="animate-ticker flex items-center gap-8 text-xs font-bold">
          {[...LIVE_TICKER_EVENTS, ...LIVE_TICKER_EVENTS].map((evt, idx) => (
            <span key={idx} className="flex items-center gap-2 whitespace-nowrap">
              <Flame className="h-3.5 w-3.5 text-[#ffd23f]" />
              <span>{evt}</span>
            </span>
          ))}
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 pt-8">
        {duelConfig.active ? (
          <div>
            {friendCopied && (
              <div className="mx-auto mb-4 max-w-2xl rounded-2xl border-2 border-[#181a2a] bg-[#e6fbf3] px-4 py-2.5 text-center text-xs font-black text-[#007a5e]">
                Invite link copied! Share it with your friend to battle.
              </div>
            )}
            <DuelArena
              category={selectedCategory}
              rivalCode={duelConfig.rivalCode}
              isFriendMode={duelConfig.isFriend}
              onExit={() => setDuelConfig({ active: false })}
            />
          </div>
        ) : (
          <>
            {/* Hero & Quick-Play Dock */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="atlas-card lg:col-span-7 flex flex-col justify-center rounded-3xl p-6 sm:p-8">
                <div className="inline-flex w-fit items-center gap-2 rounded-full border-2 border-[#181a2a] bg-[#ffd23f] px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[#181a2a]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>4-Format Global Brain Cup</span>
                </div>

                <h1 className="mt-4 text-3xl font-black tracking-tight text-[#181a2a] sm:text-5xl">
                  Outsmart strangers.{" "}
                  <span className="text-[#ff5a36]">Lift your flag.</span>
                </h1>
                <p className="mt-3 max-w-xl text-sm font-medium text-[#5a607a] sm:text-base">
                  Play 60-second 1v1 duels mixing{" "}
                  <strong className="text-[#181a2a]">Trivia</strong>,{" "}
                  <strong className="text-[#3b5bdb]">Logic IQ</strong>,{" "}
                  <strong className="text-[#007a5e]">Geo-Pin</strong>, and{" "}
                  <strong className="text-[#ff5a36]">Closest Guess</strong>.
                  Zero signup needed — every answer moves your country live.
                </p>

                {/* Category Grid */}
                <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`rounded-2xl border-2 p-3 text-left transition ${
                          active
                            ? "border-[#181a2a] bg-[#ffd23f] text-[#181a2a] shadow-[0_3px_0_#181a2a]"
                            : "border-[#181a2a]/20 bg-[#faf6ee] text-[#181a2a] hover:border-[#181a2a]"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-black">
                          <span>{cat.emoji}</span>
                          <span>{cat.label}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-[#5a607a]">
                          {cat.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Primary CTAs */}
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setDuelConfig({ active: true })}
                    className="atlas-btn flex flex-1 items-center justify-center gap-2.5 rounded-2xl bg-[#ff5a36] px-6 py-4 text-base font-black text-white sm:flex-none"
                  >
                    <Swords className="h-5 w-5" />
                    <span>Play a Stranger ({myCountry.flag})</span>
                  </button>

                  <button
                    onClick={handleCopyFriendLink}
                    className="atlas-btn flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-4 text-sm font-black text-[#181a2a]"
                  >
                    <Copy className="h-4 w-4 text-[#3b5bdb]" />
                    <span>{friendCopied ? "Invite Copied!" : "Play a Friend"}</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Daily Challenge + Party Room Cards */}
              <div className="lg:col-span-5 flex flex-col gap-5">
                <Link
                  href="/daily"
                  className="atlas-card group flex flex-1 flex-col justify-between rounded-3xl bg-[#e6fbf3] p-6 transition hover:-translate-y-0.5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#181a2a] bg-[#00b894] px-3 py-1 text-xs font-black text-white">
                        <Calendar className="h-3.5 w-3.5" />
                        Daily Challenge
                      </span>
                      <span className="text-xs font-extrabold text-[#007a5e]">
                        5 Global Puzzles
                      </span>
                    </div>
                    <h2 className="mt-3 text-xl font-black text-[#181a2a] group-hover:text-[#007a5e] transition-colors">
                      Today’s World Seed
                    </h2>
                    <p className="mt-1 text-sm font-medium text-[#5a607a]">
                      Everyone on Earth plays the exact same 5 challenges today.
                      Build your shareable emoji grid!
                    </p>
                  </div>
                  <div className="mt-4 text-sm font-black text-[#007a5e]">
                    Play Today’s Seed →
                  </div>
                </Link>

                <Link
                  href="/party"
                  className="atlas-card group flex flex-1 flex-col justify-between rounded-3xl bg-[#eef2ff] p-6 transition hover:-translate-y-0.5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#181a2a] bg-[#3b5bdb] px-3 py-1 text-xs font-black text-white">
                        <Users className="h-3.5 w-3.5" />
                        Party & Streamer Room
                      </span>
                      <span className="text-xs font-extrabold text-[#3b5bdb]">
                        2–50 Players
                      </span>
                    </div>
                    <h2 className="mt-3 text-xl font-black text-[#181a2a] group-hover:text-[#3b5bdb] transition-colors">
                      Host a Live Lobby
                    </h2>
                    <p className="mt-1 text-sm font-medium text-[#5a607a]">
                      Spin up a room code for friends, classrooms, or live
                      streams to battle across flags.
                    </p>
                  </div>
                  <div className="mt-4 text-sm font-black text-[#3b5bdb]">
                    Open Party Lobby →
                  </div>
                </Link>
              </div>
            </section>

            {/* Interactive World Map Section */}
            <section className="mt-10">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-2xl font-black text-[#181a2a]">
                    <Globe2 className="h-6 w-6 text-[#3b5bdb]" />
                    <span>Interactive World Brain Map</span>
                  </h2>
                  <p className="text-xs font-semibold text-[#5a607a]">
                    Tap any highlighted country to open its Passport Dossier &
                    head-to-head rivalries.
                  </p>
                </div>

                <button
                  onClick={() => setUseWeightedElo((v) => !v)}
                  className="atlas-btn flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-[#181a2a]"
                >
                  <Scale className="h-4 w-4 text-[#3b5bdb]" />
                  <span>
                    Ranking:{" "}
                    <strong className="text-[#ff5a36]">
                      {useWeightedElo ? "Fair Weighted Elo" : "Raw Elo"}
                    </strong>
                  </span>
                </button>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div
                  className={
                    dossierCountry ? "lg:col-span-8" : "lg:col-span-12"
                  }
                >
                  <WorldMap
                    countries={countries}
                    useWeightedElo={useWeightedElo}
                    selectedCountryCode={dossierCountry?.code ?? null}
                    onSelectCountry={(c) => setDossierCountryCode(c.code)}
                  />
                </div>

                {dossierCountry && (
                  <div className="atlas-card lg:col-span-4 rounded-3xl p-5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-4xl">{dossierCountry.flag}</span>
                        <div>
                          <h3 className="text-lg font-black text-[#181a2a]">
                            {dossierCountry.name}
                          </h3>
                          <span className="text-xs font-bold text-[#5a607a]">
                            {dossierCountry.region} ·{" "}
                            {dossierCountry.games.toLocaleString()} games
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => setDossierCountryCode(null)}
                        className="rounded-lg border border-[#181a2a]/20 p-1 text-[#5a607a] hover:bg-[#f2eadc] hover:text-[#181a2a]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-2.5">
                        <div className="text-[10px] font-black uppercase text-[#5a607a]">
                          Weighted
                        </div>
                        <div className="text-base font-black text-[#3b5bdb]">
                          {computeWeightedElo(
                            dossierCountry.rawElo,
                            dossierCountry.games
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-2.5">
                        <div className="text-[10px] font-black uppercase text-[#5a607a]">
                          Accuracy
                        </div>
                        <div className="text-base font-black text-[#007a5e]">
                          {dossierCountry.accuracy}%
                        </div>
                      </div>
                      <div className="rounded-xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-2.5">
                        <div className="text-[10px] font-black uppercase text-[#5a607a]">
                          Trophies
                        </div>
                        <div className="text-base font-black text-[#ff5a36]">
                          {dossierCountry.seasonTrophies}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border-2 border-[#181a2a]/15 bg-[#ffd23f]/30 px-3 py-2 text-xs font-bold text-[#181a2a]">
                      <span className="text-[#5a607a]">Strongest Format: </span>
                      <span>{dossierCountry.topCategory}</span>
                    </div>

                    <div className="mt-4">
                      <div className="mb-2 text-xs font-black uppercase tracking-wider text-[#5a607a]">
                        Head-to-Head Rivalries
                      </div>
                      <input
                        type="text"
                        placeholder="Filter opponent..."
                        value={h2hSearch}
                        onChange={(e) => setH2hSearch(e.target.value)}
                        className="mb-2 w-full rounded-xl border-2 border-[#181a2a]/20 bg-[#faf6ee] px-3 py-1.5 text-xs font-semibold text-[#181a2a] placeholder-[#5a607a] focus:border-[#181a2a] focus:outline-none"
                      />
                      <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                        {Object.entries(dossierCountry.h2h)
                          .filter(([code]) => {
                            const opp = countries.find((c) => c.code === code);
                            return (
                              !h2hSearch ||
                              opp?.name
                                .toLowerCase()
                                .includes(h2hSearch.toLowerCase())
                            );
                          })
                          .map(([code, rec]) => {
                            const opp = countries.find((c) => c.code === code);
                            return (
                              <div
                                key={code}
                                className="flex items-center justify-between rounded-xl border border-[#181a2a]/15 bg-[#faf6ee] px-2.5 py-1.5 text-xs font-bold"
                              >
                                <span className="flex items-center gap-1.5 text-[#181a2a]">
                                  <span>{opp?.flag}</span>
                                  <span>{opp?.name || code}</span>
                                </span>
                                <span className="font-mono">
                                  <span className="text-[#007a5e]">
                                    {rec.wins.toLocaleString()}
                                  </span>
                                  –
                                  <span className="text-[#ff5a36]">
                                    {rec.losses.toLocaleString()}
                                  </span>
                                </span>
                              </div>
                            );
                          })}
                        {Object.keys(dossierCountry.h2h).length === 0 && (
                          <div className="text-xs font-medium text-[#5a607a]">
                            No major rivalry logs yet.
                          </div>
                        )}
                      </div>
                    </div>

                    {dossierCountry.code !== myCountry.code && (
                      <button
                        onClick={() =>
                          setDuelConfig({
                            active: true,
                            rivalCode: dossierCountry.code,
                          })
                        }
                        className="atlas-btn mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff5a36] px-4 py-2.5 text-sm font-black text-white"
                      >
                        <Swords className="h-4 w-4" />
                        <span>Challenge {dossierCountry.name}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Searchable World Leaderboard */}
            <section className="atlas-card mt-10 rounded-3xl p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-black text-[#181a2a]">
                    <Trophy className="h-5 w-5 text-[#ff5a36]" />
                    <span>World Country Standings</span>
                  </h2>
                  <p className="text-xs font-semibold text-[#5a607a]">
                    {useWeightedElo
                      ? "Bayesian-weighted Elo keeps rankings fair across both large and small nations."
                      : "Raw unadjusted Elo (notice how low-volume nations spike to #1)."}
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#5a607a]" />
                  <input
                    type="text"
                    placeholder="Search country or region..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border-2 border-[#181a2a]/20 bg-[#faf6ee] py-2 pl-9 pr-3 text-sm font-semibold text-[#181a2a] placeholder-[#5a607a] focus:border-[#181a2a] focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-[#181a2a]/15 text-xs font-black uppercase tracking-wider text-[#5a607a]">
                      <th className="py-3 pr-3">#</th>
                      <th className="py-3 pr-3">Country</th>
                      <th className="py-3 pr-3">Games</th>
                      <th className="py-3 pr-3">Accuracy</th>
                      <th className="py-3 pr-3">Top Skill</th>
                      <th className="py-3 text-right">
                        {useWeightedElo ? "Weighted Elo" : "Raw Elo"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#181a2a]/10">
                    {filteredCountries.map((c, idx) => {
                      const elo = useWeightedElo
                        ? computeWeightedElo(c.rawElo, c.games)
                        : c.rawElo;
                      const isMine = c.code === myCountry.code;
                      return (
                        <tr
                          key={c.code}
                          onClick={() => setDossierCountryCode(c.code)}
                          className={`cursor-pointer transition hover:bg-[#faf6ee] ${
                            isMine ? "bg-[#ffd23f]/25" : ""
                          }`}
                        >
                          <td className="py-3 pr-3 font-black text-[#5a607a]">
                            {idx + 1}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2.5 font-extrabold text-[#181a2a]">
                              <span className="text-xl">{c.flag}</span>
                              <span>{c.name}</span>
                              {isMine && (
                                <span className="rounded-md border border-[#181a2a] bg-[#ffd23f] px-1.5 py-0.5 text-[10px] font-black text-[#181a2a]">
                                  YOU
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-mono text-xs font-bold text-[#5a607a]">
                            {c.games.toLocaleString()}
                          </td>
                          <td className="py-3 pr-3 font-mono text-xs font-black text-[#007a5e]">
                            {c.accuracy}%
                          </td>
                          <td className="py-3 pr-3 text-xs font-bold text-[#181a2a]">
                            <span className="inline-flex items-center gap-1 rounded-lg border border-[#181a2a]/15 bg-[#faf6ee] px-2 py-0.5">
                              <Compass className="h-3 w-3 text-[#3b5bdb]" />
                              {c.topCategory}
                            </span>
                          </td>
                          <td className="py-3 text-right font-mono font-black text-[#ff5a36]">
                            {elo}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
