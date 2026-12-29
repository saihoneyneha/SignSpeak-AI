import React from 'react';
import {
  AudioLines,
  BookOpen,
  Cpu,
  Moon,
  Radio,
  Sun,
  Video,
  AlertCircle,
} from 'lucide-react';
import { AppTab, TrainedModelMetadata } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  modelMeta: TrainedModelMetadata | null;
  totalSamples: number;
  isSpeaking: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  isDark,
  onToggleTheme,
  modelMeta,
  totalSamples,
  isSpeaking,
}) => {
  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'translate', label: 'Live Translator', icon: <Video className="w-4 h-4" /> },
    { id: 'train', label: 'Dataset & Train', icon: <Cpu className="w-4 h-4" /> },
    { id: 'guide', label: 'Sign Guide', icon: <BookOpen className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-surface-dark/85 backdrop-blur-xl">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-teal-600 text-white shadow-glow">
            <AudioLines className="w-5 h-5" />
            {isSpeaking && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-brand-300 border border-slate-900" />
              </span>
            )}
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white">
                SignSpeak <span className="text-brand-600 dark:text-brand-400">AI</span>
              </span>
              <span className="hidden sm:inline-flex text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-brand-500/15 text-brand-700 dark:text-brand-300">
                10 ASL Signs
              </span>
            </div>
            <p className="hidden md:block text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              Real-Time Sign Language to Speech Translator
            </p>
          </div>
        </div>

        {/* Center Tabs */}
        <nav
          aria-label="Primary"
          className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Status & Theme */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => onTabChange('train')}
            className={`hidden lg:flex badge transition-colors ${
              modelMeta
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20'
            }`}
            title="Click to open Dataset & Training Studio"
          >
            {modelMeta ? (
              <>
                <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                <span>
                  Model Active ({modelMeta.labels.length} cls
                  {modelMeta.evaluation ? ` · ${Math.round(modelMeta.evaluation.accuracy * 100)}% test` : ''})
                </span>
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Untrained · {totalSamples} samples</span>
              </>
            )}
          </button>

          <button
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
