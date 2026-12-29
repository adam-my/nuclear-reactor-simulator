"use client";

import { clamp } from "@/simulation/util";
import { useState } from "react";

export type ChartSeries = {
  label: string;
  color: string;
  values: number[];
  dashed?: boolean;
};

export type ChartProps = {
  title: string;
  unit: string;
  xs: number[];
  series: ChartSeries[];
  min: number;
  max: number;
  /** Width of the visible time window. */
  span?: number;
  width?: number;
  height?: number;
  formatX?: (x: number) => string;
};

const LEFT = 38;
const ROWS = 4;
const COLUMNS = 6;

export default function Chart({
  title, unit, xs, series, min, max, span = 400, width = 290, height = 180, formatX = String,
}: ChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const plotWidth = width - LEFT - 4;
  const plotHeight = height - 8;
  const end = xs.length ? xs[xs.length - 1] : 0;
  const px = (x: number) => LEFT + (1 - (end - x) / span) * plotWidth;
  const py = (y: number) => 4 + (1 - (clamp(y, min, max) - min) / (max - min)) * plotHeight;

  // The crosshair snaps to the nearest sample; without one the legend shows live values.
  let index = xs.length - 1;
  if (hover !== null && xs.length) {
    const x = end - (1 - (hover - LEFT) / plotWidth) * span;
    index = xs.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(xs[best] - x) ? i : best), 0);
  }

  return (
    <div style={{ width }}>
      <p className="text-white text-sm flex justify-between">
        <span>{title} ({unit})</span>
        {hover !== null && xs.length > 0 && <span className="text-[#aaa]">{formatX(xs[index])}</span>}
      </p>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title} over time`}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setHover(clamp(((e.clientX - rect.left) / rect.width) * width, LEFT, width - 4));
        }}
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: ROWS + 1 }, (_, i) => {
          const y = 4 + (i / ROWS) * plotHeight;
          return (
            <g key={i}>
              <line x1={LEFT} x2={width - 4} y1={y} y2={y} stroke="#555" strokeDasharray="1 2" />
              <text x={LEFT - 4} y={Math.min(height - 2, y + 4)} fill="#aaa" fontSize={11} textAnchor="end">
                {Math.round(max - (i / ROWS) * (max - min))}
              </text>
            </g>
          );
        })}
        {Array.from({ length: COLUMNS + 1 }, (_, i) => {
          const x = LEFT + (i / COLUMNS) * plotWidth;
          return <line key={i} x1={x} x2={x} y1={4} y2={4 + plotHeight} stroke="#555" strokeDasharray="1 2" />;
        })}
        {series.map((s) => (
          <polyline
            key={s.label}
            points={s.values.map((v, i) => `${px(xs[i]).toFixed(1)},${py(v).toFixed(1)}`).join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeDasharray={s.dashed ? "4 3" : undefined}
          />
        ))}
        {hover !== null && xs.length > 0 && (
          <g>
            <line x1={px(xs[index])} x2={px(xs[index])} y1={4} y2={4 + plotHeight} stroke="#fff" />
            {series.map((s) => (
              <circle key={s.label} cx={px(xs[index])} cy={py(s.values[index])} r={4} fill={s.color} stroke="#000" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      <div className="flex flex-wrap gap-x-3 text-white text-xs mt-1" style={{ paddingLeft: LEFT }}>
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1 whitespace-nowrap">
            <svg width={14} height={4}>
              <line x1={0} x2={14} y1={2} y2={2} stroke={s.color} strokeWidth={3} strokeDasharray={s.dashed ? "4 3" : undefined} />
            </svg>
            {s.label} {xs.length ? Math.round(s.values[index]) : "-"}
          </span>
        ))}
      </div>
    </div>
  );
}
