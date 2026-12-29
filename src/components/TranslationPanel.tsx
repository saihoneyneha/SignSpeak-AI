import React, { useState } from 'react';
import {
  Check,
  Copy,
  Delete,
  History,
  MessageSquareText,
  Trash2,
  Volume2,
} from 'lucide-react';
import { getSignByLabel } from '../config/signs';
import { PredictionResult, RecognitionStatus, TranslationEntry } from '../types';

interface TranslationPanelProps {
  currentSignLabel: string | null;
  currentConfidence: number;
  recognitionStatus: RecognitionStatus;
  latestPrediction: PredictionResult | null;
  phraseTokens: string[];
  history: TranslationEntry[];
  onSpeakPhrase: () => void;
  onUndoPhraseToken: () => void;
  onClearTranslation: () => void;
  onSpeakSingle: (text: string) => void;
  hasTrainedModel: boolean;
}

export const TranslationPanel: React.FC<TranslationPanelProps> = ({
  currentSignLabel,
  currentConfidence,
  recognitionStatus,
  latestPrediction,
  phraseTokens,
  history,
  onSpeakPhrase,
  onUndoPhraseToken,
  onClearTranslation,
  onSpeakSingle,
  hasTrainedModel,
}) => {
  const [copied, setCopied] = useState(false);

  const phraseText = phraseTokens.join(' ');
  const activeMeta = currentSignLabel ? getSignByLabel(currentSignLabel) : undefined;
  const confPct = Math.round(currentConfidence * 100);

  const topProbabilities = latestPrediction
    ? Object.entries(latestPrediction.probabilities)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
    : [];

  const handleCopy = async () => {
    const text = phraseText || currentSignLabel || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  const confidenceColor =
    confPct >= 80
      ? 'text-emerald-600 dark:text-emerald-400'
      : confPct >= 60
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-slate-500 dark:text-slate-400';

  const confidenceBarColor =
    confPct >= 80 ? 'bg-emerald-500' : confPct >= 60 ? 'bg-amber-500' : 'bg-slate-400';

  return (
    <section className="card flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="w-4 h-4 text-brand-500" />
          <h2 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
            Live Translation
          </h2>
        </div>
        <button
          onClick={onClearTranslation}
          disabled={phraseTokens.length === 0 && history.length === 0}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear All
        </button>
      </div>

      <div className="p-5 flex-1 flex flex-col gap-5">
        {/* Hero Recognized Sign Display */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-5 relative overflow-hidden">
          {recognitionStatus === 'recognized' && (
            <div className="absolute inset-0 bg-gradient-to-br from-brand-500/10 via-transparent to-transparent pointer-events-none" />
          )}

          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Currently Recognized Sign
              </p>
              <div className="mt-1.5 flex items-baseline gap-3 flex-wrap">
                <p
                  className={`text-3xl sm:text-4xl font-extrabold tracking-tight transition-colors ${
                    currentSignLabel && recognitionStatus === 'recognized'
                      ? 'text-slate-900 dark:text-white'
                      : currentSignLabel && recognitionStatus === 'neutral'
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {!hasTrainedModel
                    ? 'Awaiting Model'
                    : currentSignLabel
                    ? currentSignLabel
                    : '—'}
                </p>
                {activeMeta && activeMeta.type !== 'neutral' && (
                  <span className="badge bg-brand-500/10 text-brand-700 dark:text-brand-300 text-[10px] uppercase">
                    {activeMeta.type}
                  </span>
                )}
              </div>
            </div>

            {hasTrainedModel && currentSignLabel && (
              <div className="text-right shrink-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Confidence
                </p>
                <p className={`text-2xl font-extrabold font-mono ${confidenceColor}`}>
                  {confPct}%
                </p>
              </div>
            )}
          </div>

          {/* Confidence meter */}
          <div className="mt-4 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-150 ${confidenceBarColor}`}
              style={{ width: `${hasTrainedModel && currentSignLabel ? confPct : 0}%` }}
            />
          </div>

          {/* Top class probabilities when model is predicting */}
          {hasTrainedModel && topProbabilities.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
              {topProbabilities.map(([label, prob]) => {
                const pct = Math.round(prob * 100);
                return (
                  <div key={label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate text-slate-600 dark:text-slate-300 font-medium">
                        {label}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 ml-1">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-500/80 transition-all duration-150"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Phrase Builder */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Translated Phrase
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={onUndoPhraseToken}
                disabled={phraseTokens.length === 0}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-35 transition-colors"
                title="Remove last sign"
                aria-label="Remove last sign"
              >
                <Delete className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleCopy}
                disabled={!phraseText && !currentSignLabel}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-35 transition-colors"
                title="Copy translated text"
                aria-label="Copy translated text"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={onSpeakPhrase}
                disabled={!phraseText}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Speak
              </button>
            </div>
          </div>

          <div className="min-h-[68px] rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-center">
            {phraseText ? (
              <p className="text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                {phraseText}
              </p>
            ) : (
              <p className="text-sm text-slate-400 dark:text-slate-500 italic">
                Consecutive recognized signs will assemble into a sentence here…
              </p>
            )}
          </div>
        </div>

        {/* Translation History */}
        <div className="flex-1 flex flex-col min-h-[150px]">
          <div className="flex items-center gap-1.5 mb-2">
            <History className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              History ({history.length})
            </span>
          </div>

          <div className="flex-1 max-h-[240px] overflow-y-auto space-y-2 pr-1">
            {history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-400 dark:text-slate-500">
                No signs translated yet in this session.
              </div>
            ) : (
              history.map((entry) => (
                <div
                  key={entry.id}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 animate-fade-in"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {entry.label}
                      </span>
                      <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        {Math.round(entry.confidence * 100)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                      {entry.spoken ? ' · Spoken' : ' · Muted'}
                    </p>
                  </div>
                  <button
                    onClick={() => onSpeakSingle(entry.spokenText)}
                    className="p-2 rounded-lg text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-500/10 transition-colors"
                    title={`Speak "${entry.spokenText}"`}
                    aria-label={`Speak ${entry.spokenText}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
