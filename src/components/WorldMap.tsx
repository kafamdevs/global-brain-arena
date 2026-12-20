"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import worldData from "world-atlas/countries-110m.json";
import { CountryStats } from "@/lib/types";
import { computeWeightedElo } from "@/lib/countries";

interface WorldMapProps {
  countries?: CountryStats[];
  useWeightedElo?: boolean;
  selectedCountryCode?: string | null;
  onSelectCountry?: (country: CountryStats) => void;
  pinMode?: boolean;
  userPin?: [number, number] | null;
  targetPin?: [number, number] | null;
  onPinDrop?: (coords: [number, number]) => void;
  disabled?: boolean;
}

export function WorldMap({
  countries = [],
  useWeightedElo = true,
  selectedCountryCode,
  onSelectCountry,
  pinMode = false,
  userPin = null,
  targetPin = null,
  onPinDrop,
  disabled = false,
}: WorldMapProps) {
  const [hovered, setHovered] = useState<{
    name: string;
    country?: CountryStats;
    x: number;
    y: number;
  } | null>(null);
  const [outOfBounds, setOutOfBounds] = useState(false);
  const outOfBoundsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (outOfBoundsTimerRef.current) {
        clearTimeout(outOfBoundsTimerRef.current);
      }
    };
  }, []);

  const width = 900;
  const height = 460;

  const { geometries, projection, pathGenerator } = useMemo(() => {
    const proj = geoNaturalEarth1()
      .scale(165)
      .translate([width / 2, height / 2 + 15]);
    const pathGen = geoPath().projection(proj);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const topo = worldData as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const geo = feature(topo, topo.objects.countries) as any;
    return {
      geometries: geo.features as Array<{
        type: "Feature";
        id: string;
        properties: { name?: string };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        geometry: any;
      }>,
      projection: proj,
      pathGenerator: pathGen,
    };
  }, []);

  const countryByIso = useMemo(() => {
    const map = new Map<string, CountryStats>();
    for (const c of countries) {
      map.set(c.isoNumeric, c);
      map.set(String(Number(c.isoNumeric)), c);
    }
    return map;
  }, [countries]);

  const getFill = (isoId: string) => {
    if (pinMode) return "#f4ede0";
    const c = countryByIso.get(String(isoId));
    if (!c) return "#ede4d3";
    if (selectedCountryCode && c.code === selectedCountryCode) {
      return "#ffd23f";
    }
    const elo = useWeightedElo
      ? computeWeightedElo(c.rawElo, c.games)
      : c.rawElo;
    if (elo >= 1560) return "#ff5a36";
    if (elo >= 1540) return "#00b894";
    if (elo >= 1520) return "#3b5bdb";
    return "#748ffc";
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pinMode || disabled || !onPinDrop) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * width;
    const y = ((e.clientY - rect.top) / rect.height) * height;
    const coords = projection.invert?.([x, y]);
    const projected = coords ? projection(coords) : null;
    const isValidInOval =
      Boolean(coords) &&
      !Number.isNaN(coords![0]) &&
      !Number.isNaN(coords![1]) &&
      coords![0] >= -180 &&
      coords![0] <= 180 &&
      coords![1] >= -90 &&
      coords![1] <= 90 &&
      projected !== null &&
      Math.hypot(projected[0] - x, projected[1] - y) <= 2;

    if (isValidInOval && coords) {
      setOutOfBounds(false);
      if (outOfBoundsTimerRef.current) {
        clearTimeout(outOfBoundsTimerRef.current);
        outOfBoundsTimerRef.current = null;
      }
      onPinDrop([coords[0], coords[1]]);
    } else {
      setOutOfBounds(true);
      if (outOfBoundsTimerRef.current) {
        clearTimeout(outOfBoundsTimerRef.current);
      }
      outOfBoundsTimerRef.current = setTimeout(() => {
        setOutOfBounds(false);
      }, 2500);
    }
  };

  const projectedUserPin = userPin ? projection(userPin) : null;
  const projectedTargetPin = targetPin ? projection(targetPin) : null;

  return (
    <div className="atlas-card relative w-full overflow-hidden rounded-3xl">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        onClick={handleSvgClick}
        className={`h-auto w-full select-none ${
          pinMode && !disabled ? "cursor-crosshair" : ""
        }`}
      >
        <defs>
          <radialGradient id="atlasOcean" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#e8f3ff" />
            <stop offset="100%" stopColor="#cfe3fc" />
          </radialGradient>
        </defs>
        <rect width={width} height={height} fill="url(#atlasOcean)" />

        <g>
          {geometries.map((geo, idx) => {
            const c = countryByIso.get(String(geo.id));
            const d = pathGenerator(geo) || "";
            return (
              <path
                key={geo.id || idx}
                d={d}
                fill={getFill(String(geo.id))}
                stroke="#181a2a"
                strokeWidth={0.65}
                className={
                  !pinMode && c
                    ? "cursor-pointer transition-opacity hover:opacity-80"
                    : "transition-colors"
                }
                onMouseMove={(e) => {
                  if (pinMode) return;
                  const rect =
                    e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                  if (!rect) return;
                  setHovered({
                    name: c?.name || geo.properties?.name || "Region",
                    country: c,
                    x: e.clientX - rect.left,
                    y: e.clientY - rect.top,
                  });
                }}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  if (!pinMode && c && onSelectCountry) {
                    onSelectCountry(c);
                  }
                }}
              />
            );
          })}
        </g>

        {projectedUserPin && projectedTargetPin && (
          <line
            x1={projectedUserPin[0]}
            y1={projectedUserPin[1]}
            x2={projectedTargetPin[0]}
            y2={projectedTargetPin[1]}
            stroke="#181a2a"
            strokeWidth={2.5}
            strokeDasharray="6,4"
          />
        )}

        {projectedUserPin && (
          <g transform={`translate(${projectedUserPin[0]}, ${projectedUserPin[1]})`}>
            <circle r={12} fill="rgba(255, 90, 54, 0.25)" />
            <circle r={6} fill="#ff5a36" stroke="#181a2a" strokeWidth={2} />
          </g>
        )}

        {projectedTargetPin && (
          <g
            transform={`translate(${projectedTargetPin[0]}, ${projectedTargetPin[1]})`}
          >
            <circle r={13} fill="rgba(0, 184, 148, 0.28)" />
            <circle r={6.5} fill="#00b894" stroke="#181a2a" strokeWidth={2} />
          </g>
        )}
      </svg>

      {pinMode && outOfBounds && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-4">
          <div className="rounded-xl border-2 border-[#181a2a] bg-[#ffd23f] px-3.5 py-1.5 text-xs font-black text-[#181a2a] shadow-[0_3px_0_#181a2a]">
            Click inside the world map oval to place your pin
          </div>
        </div>
      )}

      {!pinMode && hovered && (
        <div
          className="atlas-card-sm pointer-events-none absolute z-20 rounded-xl px-3 py-2 text-xs"
          style={{
            left: Math.min(hovered.x + 12, 680),
            top: Math.max(hovered.y - 52, 8),
          }}
        >
          {hovered.country ? (
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-black text-[#181a2a]">
                <span>{hovered.country.flag}</span>
                <span>{hovered.country.name}</span>
              </div>
              <div className="font-bold text-[#3b5bdb]">
                Elo:{" "}
                {useWeightedElo
                  ? computeWeightedElo(
                      hovered.country.rawElo,
                      hovered.country.games
                    )
                  : hovered.country.rawElo}{" "}
                · {hovered.country.accuracy}% acc
              </div>
              <div className="text-[#5a607a]">
                Top: {hovered.country.topCategory}
              </div>
            </div>
          ) : (
            <div className="font-bold text-[#5a607a]">{hovered.name}</div>
          )}
        </div>
      )}

      {!pinMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#181a2a] bg-[#faf6ee] px-4 py-2.5 text-xs font-bold text-[#5a607a]">
          <span>Tap any colored country to open its Passport Dossier & Rivalries</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border border-[#181a2a] bg-[#ff5a36]" />{" "}
              1560+
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border border-[#181a2a] bg-[#00b894]" />{" "}
              1540+
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border border-[#181a2a] bg-[#3b5bdb]" />{" "}
              1520+
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
