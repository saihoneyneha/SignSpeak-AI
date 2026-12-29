import React, { useState } from 'react';
import { Cpu, Hand, Info, Search } from 'lucide-react';
import { SIGN_VOCABULARY } from '../config/signs';
import { SignIllustration } from './SignIllustration';

interface SignGuidePanelProps {
  sampleCounts: Record<string, number>;
  onPracticeInStudio: (signId: string) => void;
}

export const SignGuidePanel: React.FC<SignGuidePanelProps> = ({
  sampleCounts,
  onPracticeInStudio,
}) => {
  const [filter, setFilter] = useState<'all' | 'static' | 'dynamic' | '2 Hands'>('all');
  const [query, setQuery] = useState('');

  const filtered = SIGN_VOCABULARY.filter((sign) => {
    const matchesSearch =
      sign.label.toLowerCase().includes(query.toLowerCase()) ||
      sign.shortCue.toLowerCase().includes(query.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'static') return sign.type === 'static';
    if (filter === 'dynamic') return sign.type === 'dynamic';
    if (filter === '2 Hands') return sign.hands === '2 Hands';
    return true;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Intro Bar */}
      <div className="card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            ASL Sign Reference Guide ({SIGN_VOCABULARY.length} Supported Signs)
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Visual handshape and motion guidance for every supported gesture. Dynamic signs use a
            30-frame sequential landmark window so movement trajectory matters as much as finger
            shape.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search signs…"
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
          </div>

          {(['all', 'dynamic', 'static', '2 Hands'] as const).map((key) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                filter === key
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {key === 'all' ? 'All Signs' : key}
            </button>
          ))}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filtered.map((sign, idx) => {
          const count = sampleCounts[sign.id] ?? 0;
          return (
            <article
              key={sign.id}
              className="card p-5 flex flex-col gap-4 hover:border-brand-500/40 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sign #{SIGN_VOCABULARY.indexOf(sign) + 1} · {sign.category}
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
                    {sign.label}
                  </h3>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span
                    className={`badge text-[10px] uppercase ${
                      sign.type === 'dynamic'
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {sign.type}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <Hand className="w-3 h-3" />
                    {sign.hands}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 overflow-hidden">
                <SignIllustration signId={sign.id} accentColor={sign.accentColor} />
              </div>

              <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                {sign.shortCue}
              </p>

              <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 flex-1">
                {sign.steps.map((step, sIdx) => (
                  <li key={`${idx}-${sIdx}`} className="flex items-start gap-2">
                    <span
                      className="w-4 h-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0 mt-0.5"
                      style={{ backgroundColor: sign.accentColor }}
                    >
                      {sIdx + 1}
                    </span>
                    <span className="leading-snug">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="rounded-xl bg-slate-100/80 dark:bg-slate-800/60 px-3 py-2 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <Info className="w-3.5 h-3.5 text-brand-500 shrink-0 mt-0.5" />
                <span>{sign.tip}</span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {count} / {sign.recommendedSamples} samples recorded
                </span>
                <button
                  onClick={() => onPracticeInStudio(sign.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-500 text-white transition-colors"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Collect Sign
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
