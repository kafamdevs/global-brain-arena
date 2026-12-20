"use client";

import React from "react";

interface RadarAxis {
  label: string;
  value: number;
}

export function RadarChart({ axes }: { axes: RadarAxis[] }) {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 80;
  const levels = [0.25, 0.5, 0.75, 1];

  const angleFor = (i: number) =>
    (Math.PI * 2 * i) / axes.length - Math.PI / 2;

  const pointFor = (i: number, scale: number) => {
    const a = angleFor(i);
    return [cx + Math.cos(a) * radius * scale, cy + Math.sin(a) * radius * scale];
  };

  const dataPoints = axes
    .map((ax, i) => {
      const clamped = Math.max(15, Math.min(100, ax.value)) / 100;
      return pointFor(i, clamped).join(",");
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto h-56 w-56">
      {levels.map((lvl) => {
        const pts = axes
          .map((_, i) => pointFor(i, lvl).join(","))
          .join(" ");
        return (
          <polygon
            key={lvl}
            points={pts}
            fill="none"
            stroke="#d4cbb8"
            strokeWidth={1.2}
          />
        );
      })}

      {axes.map((_, i) => {
        const [x, y] = pointFor(i, 1);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="#d4cbb8"
            strokeWidth={1.2}
          />
        );
      })}

      <polygon
        points={dataPoints}
        fill="rgba(255, 90, 54, 0.28)"
        stroke="#ff5a36"
        strokeWidth={2.5}
      />

      {axes.map((ax, i) => {
        const [lx, ly] = pointFor(i, 1.2);
        return (
          <text
            key={ax.label}
            x={lx}
            y={ly}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-[#181a2a] text-[10.5px] font-extrabold"
          >
            {ax.label}
          </text>
        );
      })}
    </svg>
  );
}
