'use client';

import React from 'react';
import { CheckCircle2, Loader2, AlertCircle, Sparkles } from 'lucide-react';

export type LoFiUiStage =
  | 'pick'
  | 'analyzing'
  | 'converting'
  | 'encoding'
  | 'uploading'
  | 'saving'
  | 'done'
  | 'failed';

const STEPS: { key: LoFiUiStage; label: string }[] = [
  { key: 'analyzing', label: 'Analyzing audio' },
  { key: 'converting', label: 'Applying Lo-Fi effects' },
  { key: 'encoding', label: 'Encoding' },
  { key: 'uploading', label: 'Uploading to your library' },
  { key: 'saving', label: 'Saving to Lo-Fi library' },
];

function stepState(stage: LoFiUiStage, step: LoFiUiStage): 'done' | 'active' | 'pending' | 'skipped' {
  const order: LoFiUiStage[] = ['analyzing', 'converting', 'encoding', 'uploading', 'saving'];
  const idx = order.indexOf(step);
  const cur = order.indexOf(stage);
  if (stage === 'done') return idx < 4 ? 'done' : 'done';
  if (stage === 'failed') return idx < cur ? 'done' : idx === cur ? 'active' : 'pending';
  if (idx < cur) return 'done';
  if (idx === cur) return 'active';
  return 'pending';
}

interface LoFiProgressProps {
  stage: LoFiUiStage;
  /** 0–100 overall job progress. */
  progress: number;
  message?: string;
  error?: string;
  accentColor?: string;
}

export function LoFiProgress({ stage, progress, message, error, accentColor = '#a78bfa' }: LoFiProgressProps) {
  const done = stage === 'done';
  const failed = stage === 'failed';

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-bold text-white flex items-center gap-2">
            {done ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : failed ? (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            ) : (
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: accentColor }} />
            )}
            {done ? 'Lo-Fi version ready!' : failed ? 'Conversion failed' : message || 'Working…'}
          </p>
          <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
            {Math.min(100, Math.max(0, Math.round(progress)))}%
          </span>
        </div>
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.min(100, Math.max(0, progress))}%`,
              backgroundColor: failed ? '#f43f5e' : done ? '#34d399' : accentColor,
            }}
          />
        </div>
      </div>

      <ol className="space-y-1.5">
        {STEPS.map((step) => {
          const state = stepState(stage, step.key);
          return (
            <li key={step.key} className="flex items-center gap-2 text-[11px]">
              {state === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              ) : state === 'active' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" style={{ color: accentColor }} />
              ) : (
                <span className="w-3.5 h-3.5 rounded-full border border-white/20 flex-shrink-0" />
              )}
              <span
                className={
                  state === 'done'
                    ? 'text-neutral-400 line-through decoration-neutral-600'
                    : state === 'active'
                      ? 'text-white font-semibold'
                      : 'text-neutral-500'
                }
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {failed && error && (
        <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl p-2.5 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {done && (
        <p className="text-[11px] text-neutral-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" style={{ color: accentColor }} />
          Original audio stays untouched. Your Lo-Fi version is separate in the Lo-Fi library.
        </p>
      )}
    </div>
  );
}