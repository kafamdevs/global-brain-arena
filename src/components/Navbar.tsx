"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Globe2,
  Calendar,
  Users,
  Brain,
  Compass,
  LogIn,
  LogOut,
  ExternalLink,
  X,
} from "lucide-react";
import { INITIAL_COUNTRIES } from "@/lib/countries";
import { loadUserProfile, saveUserProfile } from "@/lib/storage";
import { syncProfileToFirestore } from "@/lib/firestore-sync";
import { useFirebase } from "./FirebaseProvider";

export function Navbar({
  onCountryChange,
}: {
  onCountryChange?: (code: string) => void;
}) {
  const pathname = usePathname();
  const {
    user,
    authLoading,
    isConfigured,
    authError,
    isEmbeddedIframe,
    standaloneUrl,
    signInWithGoogle,
    signOut,
    clearAuthError,
  } = useFirebase();

  const [countryCode, setCountryCode] = useState("IN");
  const [elo, setElo] = useState(1500);
  const [showCountryPicker, setShowCountryPicker] = useState(false);

  useEffect(() => {
    const syncFromStorage = () => {
      const p = loadUserProfile();
      setCountryCode(p.countryCode);
      setElo(p.elo);
    };
    syncFromStorage();
    window.addEventListener("gba-profile-updated", syncFromStorage);
    return () => {
      window.removeEventListener("gba-profile-updated", syncFromStorage);
    };
  }, [pathname, user]);

  const currentCountry =
    INITIAL_COUNTRIES.find((c) => c.code === countryCode) ||
    INITIAL_COUNTRIES[3];

  const handleSelectCountry = async (code: string) => {
    const p = loadUserProfile();
    p.countryCode = code;
    saveUserProfile(p);
    setCountryCode(code);
    setShowCountryPicker(false);
    onCountryChange?.(code);

    if (user && isConfigured) {
      try {
        await syncProfileToFirestore(user.uid, p);
      } catch (err) {
        console.error("Failed to sync country to Firestore:", err);
      }
    }
  };

  const navItems = [
    { href: "/", label: "Arena", icon: Globe2 },
    { href: "/daily", label: "Daily", icon: Calendar },
    { href: "/party", label: "Party", icon: Users },
    { href: "/profile", label: "Passport", icon: Brain },
  ];

  const userInitials = user?.displayName
    ? user.displayName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "U";

  return (
    <header className="sticky top-0 z-40 border-b-[2.5px] border-[#181a2a] bg-[#faf6ee]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="atlas-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#ffd23f] text-[#181a2a]">
            <Compass className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xl font-black tracking-tight text-[#181a2a]">
              NationIQ
            </span>
            <span className="hidden rounded-full border-2 border-[#181a2a] bg-[#ff5a36] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white sm:inline-block">
              World Cup
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold transition ${
                  active
                    ? "border-2 border-[#181a2a] bg-[#ffd23f] text-[#181a2a] shadow-[0_2px_0_#181a2a]"
                    : "border-2 border-transparent text-[#5a607a] hover:bg-[#f2eadc] hover:text-[#181a2a]"
                }`}
              >
                <Icon className="h-4 w-4 stroke-[2.25]" />
                <span className="hidden md:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="relative flex items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-full border-2 border-[#181a2a] bg-[#e6fbf3] px-3 py-1 text-xs font-extrabold text-[#007a5e] lg:flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#00b894]" />
            <span>24,812 playing</span>
          </div>

          <button
            onClick={() => setShowCountryPicker((v) => !v)}
            className="atlas-btn flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-sm font-extrabold text-[#181a2a]"
            title="Switch your country"
          >
            <span className="text-lg leading-none">{currentCountry.flag}</span>
            <span className="hidden sm:inline">{currentCountry.code}</span>
            <span className="rounded-lg border border-[#181a2a]/20 bg-[#f2eadc] px-1.5 py-0.5 text-xs font-black text-[#181a2a]">
              {elo}
            </span>
          </button>

          {!isConfigured ? (
            <span
              className="hidden rounded-xl border-2 border-[#181a2a]/30 bg-[#f2eadc] px-2.5 py-1.5 text-xs font-extrabold text-[#5a607a] sm:inline-flex"
              title="Firebase project provisioning pending ToS acceptance — running in Local Mode"
            >
              Local Mode
            </span>
          ) : authLoading ? (
            <span className="rounded-xl border-2 border-[#181a2a]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#5a607a]">
              ...
            </span>
          ) : user ? (
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-2 rounded-xl border-2 border-[#181a2a] bg-white px-2.5 py-1 text-xs font-extrabold text-[#181a2a]">
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? "User"}
                    className="h-5 w-5 rounded-full border border-[#181a2a]"
                  />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#181a2a] bg-[#ffd23f] text-[10px] font-black">
                    {userInitials}
                  </span>
                )}
                <span className="hidden max-w-[90px] truncate sm:inline">
                  {user.displayName ?? "Player"}
                </span>
              </div>
              <button
                onClick={signOut}
                className="atlas-btn flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#181a2a]"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              onClick={signInWithGoogle}
              className="atlas-btn flex items-center gap-1.5 rounded-xl bg-[#3b5bdb] px-3 py-1.5 text-xs font-black text-white"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}

          {showCountryPicker && (
            <div className="atlas-card absolute right-0 top-14 z-50 max-h-80 w-64 overflow-y-auto rounded-2xl p-2">
              <div className="px-2 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#5a607a]">
                Pick Your Flag
              </div>
              {INITIAL_COUNTRIES.map((c) => (
                <button
                  key={c.code}
                  onClick={() => handleSelectCountry(c.code)}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm font-bold transition ${
                    c.code === countryCode
                      ? "bg-[#ffd23f] text-[#181a2a]"
                      : "text-[#181a2a] hover:bg-[#f2eadc]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{c.flag}</span>
                    <span>{c.name}</span>
                  </span>
                  <span className="text-xs text-[#5a607a]">{c.rawElo}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {(authError || (isConfigured && !user && isEmbeddedIframe)) && (
        <div className="border-t-2 border-[#181a2a]/15 bg-[#fff4e6] px-4 py-2 text-xs font-bold text-[#181a2a]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span>
              {authError ??
                "Embedded preview detected — Google Sign-In works best in a standalone browser tab."}
            </span>
            <div className="flex items-center gap-3">
              {standaloneUrl && (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#181a2a] bg-[#ffd23f] px-2.5 py-1 text-xs font-black text-[#181a2a] hover:bg-[#ffdf6e]"
                >
                  <span>Open in Browser to Sign In</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {authError && (
                <button
                  onClick={clearAuthError}
                  className="rounded-md p-0.5 text-[#5a607a] hover:text-[#181a2a]"
                  aria-label="Dismiss auth notice"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
