import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SpeechSettings, VoiceProfile, VoiceProfileId } from '../types';

interface VoiceControlPanelProps {
  profiles: VoiceProfile[];
  availableVoices: SpeechSynthesisVoice[];
  settings: SpeechSettings;
  isSpeaking: boolean;
  lastSentence: string;
  speechSupported: boolean;
  onSelectProfile: (profileId: VoiceProfileId) => void;
  onPreviewVoice: (profileId: VoiceProfileId) => void;
  onUpdateSettings: (patch: Partial<SpeechSettings>) => void;
  onUpdateCustomVoice: (profileId: VoiceProfileId, voiceURI: string) => void;
  onReplayLast: () => void;
}

export const VoiceControlPanel: React.FC<VoiceControlPanelProps> = ({
  profiles,
  availableVoices,
  settings,
  isSpeaking,
  lastSentence,
  speechSupported,
  onSelectProfile,
  onPreviewVoice,
  onUpdateSettings,
  onUpdateCustomVoice,
  onReplayLast,
}) => {
  const [showVoiceMap, setShowVoiceMap] = useState(false);

  return (
    <section className="card p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center">
            <Volume2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
              Voice & Speech Synthesis
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {speechSupported
                ? `${availableVoices.length} browser voices detected · Selected voice persists across signs`
                : 'Web Speech API is not supported in this browser.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onReplayLast}
            disabled={!lastSentence || !speechSupported}
            className="btn-secondary !py-1.5 !px-3 !text-xs"
            title={lastSentence ? `Replay "${lastSentence}"` : 'Nothing spoken yet'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay Last
          </button>

          <button
            onClick={() => onUpdateSettings({ muted: !settings.muted })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
              settings.muted
                ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/30'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
            }`}
          >
            {settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {settings.muted ? 'Muted' : 'Audio On'}
          </button>
        </div>
      </div>

      {/* 3 Voice Profile Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {profiles.map((profile, idx) => {
          const selected = settings.selectedProfileId === profile.id;
          return (
            <div
              key={profile.id}
              onClick={() => onSelectProfile(profile.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectProfile(profile.id);
                }
              }}
              className={`rounded-xl border p-3.5 cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                selected
                  ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/10 ring-1 ring-brand-500/40'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Voice {idx + 1}
                      </span>
                      {selected && isSpeaking && (
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-brand-500 animate-ping" />
                      )}
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {profile.name}
                    </h3>
                  </div>
                  {selected && (
                    <CheckCircle2 className="w-4 h-4 text-brand-500 shrink-0 mt-0.5" />
                  )}
                </div>
                <p className="text-[11px] font-semibold text-brand-700 dark:text-brand-300 mt-0.5">
                  {profile.subtitle}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {profile.description}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                <span
                  className="text-[10px] text-slate-500 dark:text-slate-400 truncate"
                  title={profile.resolvedVoiceName}
                >
                  {profile.resolvedVoiceName}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewVoice(profile.id);
                  }}
                  disabled={!speechSupported}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400 hover:text-brand-600 dark:hover:text-brand-300 transition-colors shrink-0"
                >
                  <Play className="w-3 h-3" />
                  Preview
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sliders & Auto-speak toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-1">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="speech-rate" className="font-semibold text-slate-700 dark:text-slate-300">
              Speech Speed
            </label>
            <span className="font-mono text-brand-600 dark:text-brand-400 font-semibold">
              {settings.rate.toFixed(2)}×
            </span>
          </div>
          <input
            id="speech-rate"
            type="range"
            min={0.6}
            max={1.6}
            step={0.05}
            value={settings.rate}
            onChange={(e) => onUpdateSettings({ rate: parseFloat(e.target.value) })}
            className="w-full"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="speech-pitch" className="font-semibold text-slate-700 dark:text-slate-300">
              Voice Pitch
            </label>
            <span className="font-mono text-brand-600 dark:text-brand-400 font-semibold">
              {settings.pitch.toFixed(2)}
            </span>
          </div>
          <input
            id="speech-pitch"
            type="range"
            min={0.6}
            max={1.5}
            step={0.05}
            value={settings.pitch}
            onChange={(e) => onUpdateSettings({ pitch: parseFloat(e.target.value) })}
            className="w-full"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <div className="sm:text-right">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Auto-Speak Signs
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Speak immediately on recognition
            </p>
          </div>
          <button
            role="switch"
            aria-checked={settings.autoSpeak}
            onClick={() => onUpdateSettings({ autoSpeak: !settings.autoSpeak })}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/50 ${
              settings.autoSpeak ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                settings.autoSpeak ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Optional custom system voice mapping */}
      {availableVoices.length > 0 && (
        <div className="border-t border-slate-200/70 dark:border-slate-800/80 pt-3">
          <button
            type="button"
            onClick={() => setShowVoiceMap((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
          >
            {showVoiceMap ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Customize OS Voice Mapping
          </button>

          {showVoiceMap && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
              {profiles.map((profile) => (
                <div key={profile.id} className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    {profile.name} Engine Voice
                  </label>
                  <select
                    value={settings.customVoiceURIs[profile.id] ?? profile.voiceURI ?? ''}
                    onChange={(e) => onUpdateCustomVoice(profile.id, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                  >
                    {availableVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
