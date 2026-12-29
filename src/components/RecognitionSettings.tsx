import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { RecognitionConfig } from '../types';

interface RecognitionSettingsProps {
  config: RecognitionConfig;
  onChange: (patch: Partial<RecognitionConfig>) => void;
}

export const RecognitionSettings: React.FC<RecognitionSettingsProps> = ({
  config,
  onChange,
}) => {
  return (
    <section className="card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="w-4 h-4 text-brand-500" />
        <h2 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
          Recognition Tuning
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Confidence Threshold
            </label>
            <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
              {Math.round(config.confidenceThreshold * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.45}
            max={0.95}
            step={0.05}
            value={config.confidenceThreshold}
            onChange={(e) => onChange({ confidenceThreshold: parseFloat(e.target.value) })}
            className="w-full"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Predictions below this are shown as uncertain.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Stabilization Window
            </label>
            <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
              {config.stabilityFrames} frames
            </span>
          </div>
          <input
            type="range"
            min={3}
            max={12}
            step={1}
            value={config.stabilityFrames}
            onChange={(e) => onChange({ stabilityFrames: parseInt(e.target.value, 10) })}
            className="w-full"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Consecutive matches required before confirming.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Speech Cooldown
            </label>
            <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
              {(config.speechCooldownMs / 1000).toFixed(1)}s
            </span>
          </div>
          <input
            type="range"
            min={600}
            max={3500}
            step={200}
            value={config.speechCooldownMs}
            onChange={(e) => onChange({ speechCooldownMs: parseInt(e.target.value, 10) })}
            className="w-full"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Prevents rapid repeated spoken outputs.
          </p>
        </div>
      </div>
    </section>
  );
};
