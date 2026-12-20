"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Play, Users, Zap } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { DuelArena } from "@/components/DuelArena";
import { useFirebase } from "@/components/FirebaseProvider";
import { INITIAL_COUNTRIES } from "@/lib/countries";
import {
  createOrJoinPartyRoom,
  leavePartyRoom,
  startPartyRoomMatch,
  subscribePartyRoom,
  updatePartyRoomCategory,
} from "@/lib/firestore-sync";
import { loadUserProfile } from "@/lib/storage";
import { CategoryId, PartyRoom } from "@/lib/types";

function sanitizeRoomCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 30);
  return cleaned.length >= 3 ? cleaned : null;
}

function PartyRoomContent() {
  const searchParams = useSearchParams();
  const roomFromUrl = sanitizeRoomCode(searchParams.get("room"));
  const { user, isConfigured } = useFirebase();

  const [roomCode, setRoomCode] = useState<string | null>(roomFromUrl);
  const [copied, setCopied] = useState(false);
  const [category, setCategory] = useState<CategoryId>("mixed");
  const [started, setStarted] = useState(false);
  const [myCountryCode, setMyCountryCode] = useState("IN");
  const [partyRoom, setPartyRoom] = useState<PartyRoom | null>(null);
  const prevRoomStatusRef = useRef<PartyRoom["status"] | null>(null);
  const dismissedStartedRef = useRef(false);

  useEffect(() => {
    setMyCountryCode(loadUserProfile().countryCode);
    if (roomFromUrl) {
      setRoomCode(roomFromUrl);
    } else {
      const code = `ARENA-${Math.floor(100 + Math.random() * 899)}`;
      setRoomCode(code);
    }
  }, [roomFromUrl]);

  const myCountry =
    INITIAL_COUNTRIES.find((c) => c.code === myCountryCode) ||
    INITIAL_COUNTRIES[3];

  useEffect(() => {
    if (!user || !isConfigured || !roomCode) {
      setPartyRoom(null);
      return;
    }

    const profile = loadUserProfile();
    const country =
      INITIAL_COUNTRIES.find((c) => c.code === profile.countryCode) ||
      INITIAL_COUNTRIES[3];

    let active = true;
    let unsubscribe = () => {};
    prevRoomStatusRef.current = null;
    dismissedStartedRef.current = false;

    void (async () => {
      try {
        await createOrJoinPartyRoom({
          roomCode,
          player: {
            uid: user.uid,
            name: profile.name || user.displayName || "Challenger",
            countryCode: country.code,
            flag: country.flag,
            countryName: country.name,
            ready: true,
            joinedAt: new Date().toISOString(),
          },
          defaultCategory: category,
        });

        if (!active) return;

        unsubscribe = subscribePartyRoom(
          roomCode,
          (room) => {
            if (!active) return;
            const prevStatus = prevRoomStatusRef.current;
            prevRoomStatusRef.current = room ? room.status : null;
            setPartyRoom(room);
            if (room) {
              setCategory(room.category);
              if (
                room.status === "started" &&
                prevStatus !== "started" &&
                !dismissedStartedRef.current
              ) {
                setStarted(true);
              }
              if (room.status !== "started") {
                dismissedStartedRef.current = false;
              }
            }
          },
          (err) => {
            console.error("Party room subscription error:", err);
          }
        );
      } catch (err) {
        console.error("Failed to join Firestore party room:", err);
      }
    })();

    return () => {
      active = false;
      unsubscribe();
      void leavePartyRoom(roomCode, user.uid).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isConfigured, roomCode]);

  const localPlayers = [
    { name: "You (Host)", flag: myCountry.flag, country: myCountry.name },
    { name: "TokyoDrift", flag: "🇯🇵", country: "Japan" },
    { name: "BerlinWall99", flag: "🇩🇪", country: "Germany" },
    { name: "AussieAce", flag: "🇦🇺", country: "Australia" },
  ];

  const lobbyPlayers =
    partyRoom && partyRoom.players.length > 0
      ? partyRoom.players.map((p) => ({
          name:
            p.uid === partyRoom.hostId
              ? `${p.name} (Host)`
              : p.name,
          flag: p.flag,
          country: p.countryName,
        }))
      : localPlayers;

  const isHost =
    !partyRoom || !user || partyRoom.hostId === user.uid;

  const handleCategoryChange = (nextCat: CategoryId) => {
    setCategory(nextCat);
    if (user && isConfigured && partyRoom && isHost && roomCode) {
      void updatePartyRoomCategory(roomCode, nextCat).catch(console.error);
    }
  };

  const handleStartMatch = () => {
    dismissedStartedRef.current = false;
    if (user && isConfigured && partyRoom && isHost && roomCode) {
      void startPartyRoomMatch(roomCode).catch(console.error);
    }
    setStarted(true);
  };

  const handleCopy = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}/party?room=${roomCode}`;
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
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen pb-16">
      <Navbar onCountryChange={(c) => setMyCountryCode(c)} />

      <main className="mx-auto max-w-4xl px-4 pt-8">
        {started ? (
          <DuelArena
            category={category}
            isFriendMode
            onExit={() => {
              dismissedStartedRef.current = true;
              setStarted(false);
            }}
          />
        ) : (
          <div className="atlas-card rounded-3xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#181a2a]/15 pb-6">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#181a2a] bg-[#3b5bdb] px-3 py-1 text-xs font-black text-white">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    Party & Streamer Lobby
                    {partyRoom ? " · Live Sync" : ""}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-black text-[#181a2a] sm:text-3xl">
                  Room {roomCode ?? "..."}
                </h1>
                <p className="text-sm font-medium text-[#5a607a]">
                  Share this room code with friends or stream viewers to battle
                  across flags.
                </p>
              </div>

              <button
                onClick={handleCopy}
                className="atlas-btn flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-black text-[#181a2a]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[#00b894]" />
                    <span>Invite Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#3b5bdb]" />
                    <span>Copy Invite Link</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div>
                <h2 className="mb-3 text-xs font-black uppercase tracking-wider text-[#5a607a]">
                  Players in Lobby ({lobbyPlayers.length} / 50)
                </h2>
                <div className="space-y-2.5">
                  {lobbyPlayers.map((p, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{p.flag}</span>
                        <div>
                          <div className="text-sm font-black text-[#181a2a]">
                            {p.name}
                          </div>
                          <div className="text-xs font-semibold text-[#5a607a]">
                            {p.country}
                          </div>
                        </div>
                      </div>
                      <span className="rounded-full border border-[#181a2a] bg-[#00b894] px-2.5 py-0.5 text-[11px] font-black text-white">
                        Ready
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border-2 border-[#181a2a]/15 bg-[#faf6ee] p-5">
                <div>
                  <h2 className="mb-3 text-xs font-black uppercase tracking-wider text-[#5a607a]">
                    Match Settings
                  </h2>
                  <label className="block text-xs font-extrabold text-[#181a2a]">
                    Question Format Mode
                  </label>
                  <select
                    value={category}
                    disabled={!isHost}
                    onChange={(e) =>
                      handleCategoryChange(e.target.value as CategoryId)
                    }
                    className="mt-1.5 w-full rounded-xl border-2 border-[#181a2a] bg-white px-3 py-2.5 text-sm font-bold text-[#181a2a] focus:outline-none disabled:opacity-60"
                  >
                    <option value="mixed">
                      Mixed Brain Duel (Trivia + Logic + Geo + Guess)
                    </option>
                    <option value="logic">Logic & IQ Only</option>
                    <option value="geo">Geo-Pin Map Only</option>
                    <option value="history">History</option>
                    <option value="sports">Sports</option>
                    <option value="math">Math</option>
                  </select>

                  <div className="mt-4 flex items-center gap-2 rounded-xl border-2 border-[#181a2a]/15 bg-[#eef2ff] p-3 text-xs font-bold text-[#3b5bdb]">
                    <Zap className="h-4 w-4 shrink-0" />
                    <span>
                      Every player’s score contributes to their country’s live
                      match tally.
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleStartMatch}
                  disabled={!isHost}
                  className="atlas-btn mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ffd23f] px-5 py-3.5 text-sm font-black text-[#181a2a] disabled:opacity-60"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {isHost ? "Start Party Match" : "Waiting for Host..."}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function PartyRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen pb-16">
          <Navbar />
          <main className="mx-auto max-w-4xl px-4 pt-8">
            <div className="atlas-card rounded-3xl p-8 text-center text-sm font-bold text-[#5a607a]">
              Loading party lobby...
            </div>
          </main>
        </div>
      }
    >
      <PartyRoomContent />
    </Suspense>
  );
}
