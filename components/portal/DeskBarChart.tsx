'use client';

import { useState } from 'react';
import type { DeskSeriesPoint } from '@/lib/portal/desk-series';

function dayLabel(t: string) {
  const date = new Date(`${t}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return t;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function DeskBarChart({
  title,
  points,
  emptyHint,
  format = (n) => n.toLocaleString('en-IN'),
  height = 140,
}: {
  title: string;
  points: DeskSeriesPoint[];
  emptyHint: string;
  format?: (n: number) => string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((point) => point.value));
  const shown = hover != null ? points[hover] : null;
  const step = Math.max(1, Math.ceil(points.length / 8));

  return (
    <section className="rounded border border-hairline p-4 space-y-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {!points.length || max === 0 ? (
        <p className="text-sm text-text-muted-v4" style={{ minHeight: height }}>
          {emptyHint}
        </p>
      ) : (
        <div>
          <div className="mb-1 flex h-5 justify-between text-[11.5px] text-text-muted-v4">
            <span>
              {shown
                ? `${dayLabel(shown.t)}: ${format(shown.value)}${shown.part ? ` · ${format(shown.part)} failed` : ''}`
                : `Peak ${format(max)}`}
            </span>
          </div>
          <div
            className="flex items-end gap-px border-b border-hairline"
            style={{ height }}
            onMouseLeave={() => setHover(null)}
            role="img"
            aria-label={title}
          >
            {points.map((point, index) => (
              <div
                key={point.t}
                className="flex h-full min-w-0 flex-1 items-end"
                onMouseEnter={() => setHover(index)}
                title={`${dayLabel(point.t)}: ${format(point.value)}`}
              >
                <div
                  className={`relative w-full rounded-t-sm ${hover === index ? 'bg-signal' : 'bg-signal/70'}`}
                  style={{ height: point.value ? `${Math.max(2, (point.value / max) * 100)}%` : 0 }}
                >
                  {point.part ? (
                    <div
                      className="absolute inset-x-0 bottom-0 bg-red-500"
                      style={{ height: `${(point.part / point.value) * 100}%` }}
                    />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10.5px] text-text-muted-v4">
            {points.filter((_, index) => index % step === 0).map((point) => (
              <span key={point.t}>{dayLabel(point.t)}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
