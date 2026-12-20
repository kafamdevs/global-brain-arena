"use client";

import React, { useState } from "react";
import { Check, Copy, Share2, X } from "lucide-react";

interface ShareCardModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  shareText: string;
  myFlag: string;
  myCountryName: string;
  myScore: number;
  oppFlag?: string;
  oppCountryName?: string;
  oppScore?: number;
  grid?: ("hit" | "miss")[];
  eloDelta?: number;
}

export function ShareCardModal({
  open,
  onClose,
  title,
  subtitle,
  shareText,
  myFlag,
  myCountryName,
  myScore,
  oppFlag,
  oppCountryName,
  oppScore,
  grid,
  eloDelta,
}: ShareCardModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = shareText;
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

  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareText
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#181a2a]/60 p-4 backdrop-blur-sm">
      <div className="atlas-card relative w-full max-w-md rounded-3xl p-6">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full border-2 border-[#181a2a] bg-[#faf6ee] p-1.5 text-[#181a2a] hover:bg-[#ffd23f]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#3b5bdb]">
          <Share2 className="h-4 w-4" />
          <span>Passport Stamp Card</span>
        </div>

        <div className="mb-5 rounded-2xl border-2 border-[#181a2a] bg-[#faf6ee] p-5 text-center">
          <div className="text-[11px] font-black uppercase tracking-widest text-[#5a607a]">
            NationIQ · World Cup Arena
          </div>
          <h3 className="mt-1 text-xl font-black text-[#181a2a]">{title}</h3>
          <p className="text-xs font-semibold text-[#5a607a]">{subtitle}</p>

          {oppFlag ? (
            <div className="my-5 flex items-center justify-center gap-4">
              <div className="text-center">
                <div className="text-4xl">{myFlag}</div>
                <div className="mt-1 text-xs font-bold text-[#181a2a]">
                  {myCountryName}
                </div>
              </div>
              <div className="rounded-xl border-2 border-[#181a2a] bg-[#ffd23f] px-4 py-2 text-2xl font-black tracking-wider text-[#181a2a]">
                {myScore} – {oppScore}
              </div>
              <div className="text-center">
                <div className="text-4xl">{oppFlag}</div>
                <div className="mt-1 text-xs font-bold text-[#181a2a]">
                  {oppCountryName}
                </div>
              </div>
            </div>
          ) : (
            <div className="my-5">
              <div className="text-4xl">{myFlag}</div>
              <div className="mt-2 inline-block rounded-xl border-2 border-[#181a2a] bg-[#ffd23f] px-4 py-1 text-2xl font-black text-[#181a2a]">
                {myScore} / 5
              </div>
            </div>
          )}

          {grid && (
            <div className="mb-3 flex justify-center gap-1.5">
              {grid.map((g, i) => (
                <span
                  key={i}
                  className={`flex h-7 w-7 items-center justify-center rounded-md border-2 border-[#181a2a] text-xs font-black ${
                    g === "hit"
                      ? "bg-[#00b894] text-white"
                      : "bg-[#ff5a36] text-white"
                  }`}
                >
                  {g === "hit" ? "✓" : "✕"}
                </span>
              ))}
            </div>
          )}

          {typeof eloDelta === "number" && (
            <div className="inline-block rounded-full border-2 border-[#181a2a] bg-white px-3 py-1 text-xs font-black text-[#3b5bdb]">
              Personal Elo {eloDelta >= 0 ? `+${eloDelta}` : eloDelta}
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleCopy}
            className="atlas-btn flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-[#181a2a]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-[#00b894]" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Copy Card</span>
              </>
            )}
          </button>
          <a
            href={xUrl}
            target="_blank"
            rel="noreferrer"
            className="atlas-btn flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ffd23f] px-4 py-2.5 text-sm font-black text-[#181a2a]"
          >
            Post on X
          </a>
        </div>
      </div>
    </div>
  );
}
