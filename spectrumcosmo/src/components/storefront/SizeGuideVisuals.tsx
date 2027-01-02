'use client';

import { useState } from 'react';

export type PrintSizeKey = 'A4' | 'A3' | 'A2';

export const PRINT_SPECS: Record<
  PrintSizeKey,
  { label: string; cm: string; widthCm: number; heightCm: number; note: string }
> = {
  A4: {
    label: 'A4',
    cm: '21 × 29.7 cm',
    widthCm: 21,
    heightCm: 29.7,
    note: 'Compact chest/front artwork; fits most adult tees and hoodies cleanly.',
  },
  A3: {
    label: 'A3',
    cm: '29.7 × 42 cm',
    widthCm: 29.7,
    heightCm: 42,
    note: 'Bold statement print; verify chest/back seam clearance on smaller sizes.',
  },
  A2: {
    label: 'A2',
    cm: '42 × 59.4 cm',
    widthCm: 42,
    heightCm: 59.4,
    note: 'Large artwork format; print-zone suitability and placement are confirmed per order.',
  },
};

const BOX_SCALE: Record<PrintSizeKey, { w: number; h: number }> = {
  A4: { w: 48, h: 68 },
  A3: { w: 68, h: 96 },
  A2: { w: 92, h: 124 },
};

export function GarmentComparisonGrid({ garment }: { garment: 'tshirt' | 'hoodie' }) {
  const isHoodie = garment === 'hoodie';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {(['A4', 'A3', 'A2'] as PrintSizeKey[]).map((size) => {
        const spec = PRINT_SPECS[size];
        const box = BOX_SCALE[size];

        return (
          <div
            key={size}
            className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-4 flex flex-col items-center text-center"
          >
            <div className="flex w-full items-center justify-between text-xs mb-2">
              <span className="font-bold text-[var(--foreground)]">{size} Artwork</span>
              <span className="text-[var(--foreground-muted)] tabular-nums">{spec.cm}</span>
            </div>

            <svg
              viewBox="0 0 180 190"
              className="w-full max-w-[190px] h-auto text-neutral-950 dark:text-white"
              role="img"
              aria-label={`${size} graphic (${spec.cm}) illustrated on a ${
                isHoodie ? 'hoodie' : 'T-shirt'
              }`}
            >
              <path
                d={
                  isHoodie
                    ? 'M52 34 L72 18 Q90 32 108 18 L128 34 L162 62 L144 92 L126 78 L126 176 L54 176 L54 78 L36 92 L18 62 Z'
                    : 'M54 34 L76 22 Q90 32 104 22 L126 34 L160 58 L142 86 L124 74 L124 174 L56 174 L56 74 L38 86 L20 58 Z'
                }
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {isHoodie && (
                <path
                  d="M82 32 L82 62 M98 32 L98 60"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="3 2"
                  opacity="0.65"
                />
              )}

              <rect
                x={90 - box.w / 2}
                y={108 - box.h / 2}
                width={box.w}
                height={box.h}
                rx="4"
                fill="rgba(234,88,12,0.22)"
                stroke="#ea580c"
                strokeWidth="2"
              />

              <line
                x1={90 - box.w / 2}
                y1={108 - box.h / 2 - 9}
                x2={90 + box.w / 2}
                y2={108 - box.h / 2 - 9}
                stroke="#ea580c"
                strokeWidth="1.5"
              />
              <text
                x="90"
                y={108 - box.h / 2 - 13}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#ea580c"
              >
                {size} · {spec.widthCm}cm
              </text>

              <text
                x="90"
                y={111}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="currentColor"
              >
                {spec.heightCm}cm
              </text>
            </svg>

            <p className="mt-2 text-xs text-[var(--foreground-muted)] leading-relaxed">
              {spec.note}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function PosterScaleComparison() {
  const [selected, setSelected] = useState<PrintSizeKey>('A3');

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[var(--foreground)]">
            Interactive Poster Scale (A4 vs. A3 vs. A2)
          </h3>
          <p className="text-xs text-[var(--foreground-muted)]">
            Dimensions represent actual artwork size; double-check wall/frame clearance.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] p-1">
          {(['A4', 'A3', 'A2'] as PrintSizeKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition ${
                selected === key
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:gap-5 items-end pt-2">
        {(['A4', 'A3', 'A2'] as PrintSizeKey[]).map((key) => {
          const spec = PRINT_SPECS[key];
          const heightClass =
            key === 'A4' ? 'h-28 sm:h-32' : key === 'A3' ? 'h-40 sm:h-48' : 'h-56 sm:h-64';
          const isHighlighted = selected === key;

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              className="group flex flex-col items-center text-center focus:outline-none"
            >
              <div
                className={`w-full max-w-[170px] ${heightClass} rounded-xl border-2 transition-all flex flex-col items-center justify-center p-2 ${
                  isHighlighted
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10 shadow-sm'
                    : 'border-[var(--border)] bg-[var(--background-secondary)] group-hover:border-[var(--primary)]/50'
                }`}
              >
                <span className="text-sm sm:text-base font-bold text-[var(--foreground)]">
                  {key}
                </span>
                <span className="text-[11px] sm:text-xs text-[var(--foreground-muted)] tabular-nums mt-0.5">
                  {spec.cm}
                </span>
              </div>
              <span className="mt-2 text-xs font-medium text-[var(--foreground-muted)]">
                ↕ {spec.heightCm} cm · ↔ {spec.widthCm} cm
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
