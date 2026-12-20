"use client";

import React, { useEffect, useState } from "react";
import { Award, Brain, Flame, History, ShieldCheck, Trophy } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { RadarChart } from "@/components/RadarChart";
import { useFirebase } from "@/components/FirebaseProvider";
import { INITIAL_COUNTRIES } from "@/lib/countries";
import {
  loadProfileFromFirestore,
  syncProfileToFirestore,
} from "@/lib/firestore-sync";
import {
  DEFAULT_PROFILE,
  loadUserProfile,
  saveUserProfile,
} from "@/lib/storage";
import { UserProfile } from "@/lib/types";

export default function ProfilePage() {
  const { user, isConfigured } = useFirebase();
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");

  useEffect(() => {
    const p = loadUserProfile();
    setProfile(p);
    setNameInput(p.name);

    if (!user || !isConfigured) return;
    let cancelled = false;
    void (async () => {
      try {
        const remote = await loadProfileFromFirestore(user.uid);
        if (!cancelled && remote) {
          setProfile(remote);
          setNameInput(remote.name);
        }
      } catch (err) {
        console.error("Failed to load Firestore profile:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isConfigured]);

  const myCountry =
    INITIAL_COUNTRIES.find((c) => c.code === profile.countryCode) ||
    INITIAL_COUNTRIES[3];

  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.wins / profile.gamesPlayed) * 100)
      : 0;

  const pct = (cat: keyof UserProfile["categoryStats"]) => {
    const s = profile.categoryStats[cat];
    if (!s || s.total === 0) return 0;
    return Math.round((s.correct / s.total) * 100);
  };

  const radarAxes = [
    { label: "Trivia", value: pct("trivia") },
    { label: "Logic", value: pct("logic") },
    { label: "Geo-Pin", value: pct("geo") },
    { label: "History", value: pct("history") },
    { label: "Sports", value: pct("sports") },
    { label: "Math", value: pct("math") },
  ];

  const handleSaveName = () => {
    const trimmed = nameInput.trim().slice(0, 60) || "Guest Challenger";
    const updated = { ...profile, name: trimmed };
    saveUserProfile(updated);
    setProfile(updated);
    setEditingName(false);
    if (user && isConfigured) {
      void syncProfileToFirestore(user.uid, updated).catch(console.error);
    }
  };

  return (
    <div className="min-h-screen pb-16">
      <Navbar
        onCountryChange={(code) =>
          setProfile((prev) => ({ ...prev, countryCode: code }))
        }
      />

      <main className="mx-auto max-w-5xl px-4 pt-8">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="atlas-card lg:col-span-5 rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#181a2a] bg-[#ffd23f] px-3 py-1 text-xs font-black text-[#181a2a]">
                <Brain className="h-3.5 w-3.5" />
                <span>Brain Passport</span>
              </span>
              <span className="text-3xl">{myCountry.flag}</span>
            </div>

            <div className="mt-5">
              {editingName ? (
                <div className="flex gap-2">
                  <input
                    value={nameInput}
                    maxLength={60}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="flex-1 rounded-xl border-2 border-[#181a2a] bg-[#faf6ee] px-3 py-1.5 text-sm font-bold text-[#181a2a] focus:outline-none"
                  />
                  <button
                    onClick={handleSaveName}
                    className="atlas-btn rounded-xl bg-[#ffd23f] px-3 py-1.5 text-xs font-black text-[#181a2a]"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <h1 className="text-2xl font-black text-[#181a2a]">
                    {profile.name}
                  </h1>
                  <button
                    onClick={() => setEditingName(true)}
                    className="text-xs font-extrabold text-[#3b5bdb] hover:underline"
                  >
                    Edit
                  </button>
                </div>
              )}
              <p className="text-xs font-bold text-[#5a607a]">
                Representing {myCountry.name}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-3">
                <div className="text-[10px] font-black uppercase text-[#5a607a]">
                  Personal Elo
                </div>
                <div className="mt-0.5 text-xl font-black text-[#3b5bdb]">
                  {profile.elo}
                </div>
              </div>
              <div className="rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-3">
                <div className="text-[10px] font-black uppercase text-[#5a607a]">
                  Win Rate
                </div>
                <div className="mt-0.5 text-xl font-black text-[#007a5e]">
                  {winRate}%
                </div>
              </div>
              <div className="rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-3">
                <div className="text-[10px] font-black uppercase text-[#5a607a]">
                  Best Streak
                </div>
                <div className="mt-0.5 flex items-center justify-center gap-1 text-xl font-black text-[#ff5a36]">
                  <Flame className="h-4 w-4" />
                  <span>{profile.bestStreak}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-4">
              <div className="mb-1 text-center text-xs font-black uppercase tracking-wider text-[#5a607a]">
                6-Axis Skill Profile
              </div>
              <RadarChart axes={radarAxes} />
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#5a607a]">
                <Award className="h-3.5 w-3.5 text-[#ff5a36]" />
                <span>Passport Stamps</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.badges.map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1 rounded-xl border-2 border-[#181a2a] bg-[#ffd23f] px-2.5 py-1 text-xs font-black text-[#181a2a]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {b}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="atlas-card lg:col-span-7 rounded-3xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-black text-[#181a2a]">
                <History className="h-5 w-5 text-[#3b5bdb]" />
                <span>Recent Duels ({profile.recentMatches.length})</span>
              </h2>
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#5a607a]">
                <Trophy className="h-4 w-4 text-[#ff5a36]" />
                <span>{profile.wins} Wins</span>
              </div>
            </div>

            {profile.recentMatches.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#181a2a]/20 bg-[#faf6ee] text-center">
                <p className="text-sm font-black text-[#181a2a]">
                  No duels played yet!
                </p>
                <p className="mt-1 text-xs font-semibold text-[#5a607a]">
                  Play a 1v1 Brain Duel or Daily Challenge to build your skill
                  radar and earn passport stamps.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {profile.recentMatches.map((m) => {
                  const opp = INITIAL_COUNTRIES.find(
                    (c) => c.code === m.opponentCountry
                  );
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`rounded-lg border border-[#181a2a] px-2 py-1 text-xs font-black uppercase ${
                            m.result === "win"
                              ? "bg-[#00b894] text-white"
                              : m.result === "loss"
                              ? "bg-[#ff5a36] text-white"
                              : "bg-[#ffd23f] text-[#181a2a]"
                          }`}
                        >
                          {m.result}
                        </span>
                        <div>
                          <div className="text-sm font-black text-[#181a2a]">
                            vs {opp?.flag} {m.opponentName}
                          </div>
                          <div className="text-xs font-semibold text-[#5a607a]">
                            {m.mode.toUpperCase()} · Score {m.myScore}–{m.oppScore}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`font-mono text-sm font-black ${
                          m.eloDelta >= 0
                            ? "text-[#007a5e]"
                            : "text-[#ff5a36]"
                        }`}
                      >
                        {m.eloDelta >= 0 ? `+${m.eloDelta}` : m.eloDelta}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
