import { SpeechSettings, VoiceProfile, VoiceProfileId } from '../types';

const FEMALE_HINTS = [
  'aria', 'zira', 'samantha', 'victoria', 'jenny', 'maya', 'sonia', 'libby',
  'clara', 'ava', 'emma', 'olivia', 'karen', 'moira', 'tessa', 'fiona',
  'susan', 'hazel', 'heera', 'female', 'woman', 'google us english',
  'google uk english female',
];

const MALE_HINTS = [
  'david', 'mark', 'guy', 'christopher', 'eric', 'ryan', 'thomas', 'daniel',
  'alex', 'george', 'james', 'ravi', 'male', 'man', 'google uk english male',
  'microsoft david', 'microsoft mark', 'microsoft guy', 'microsoft ryan',
];

const DEFAULT_PROFILE_TEMPLATES: Array<Omit<VoiceProfile, 'voiceURI' | 'resolvedVoiceName'>> = [
  {
    id: 'voice-1',
    name: 'Clara',
    subtitle: 'Female · Natural & Friendly',
    description: 'Warm, clear cadence tuned for everyday assistive conversations.',
    preferredGender: 'female',
    defaultRate: 1.0,
    defaultPitch: 1.04,
  },
  {
    id: 'voice-2',
    name: 'David',
    subtitle: 'Male · Clear & Professional',
    description: 'Steady, articulate delivery ideal for presentations or quiet rooms.',
    preferredGender: 'male',
    defaultRate: 0.96,
    defaultPitch: 0.9,
  },
  {
    id: 'voice-3',
    name: 'Aria',
    subtitle: 'Female · Soft & Conversational',
    description: 'Gentle, slightly slower pacing with a soft upward tone.',
    preferredGender: 'female',
    defaultRate: 0.92,
    defaultPitch: 1.12,
  },
];

function scoreVoice(voice: SpeechSynthesisVoice, gender: 'female' | 'male', indexOffset: number): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (lang.startsWith('en-us')) score += 40;
  else if (lang.startsWith('en-gb')) score += 32;
  else if (lang.startsWith('en')) score += 24;
  else score -= 30;

  if (name.includes('natural') || name.includes('neural') || name.includes('online')) score += 25;
  if (name.includes('google')) score += 10;

  const targetHints = gender === 'female' ? FEMALE_HINTS : MALE_HINTS;
  const oppositeHints = gender === 'female' ? MALE_HINTS : FEMALE_HINTS;

  if (targetHints.some((h) => name.includes(h))) score += 35;
  if (oppositeHints.some((h) => name.includes(h))) score -= 35;

  // Prefer distinct voices between Voice 1 and Voice 3
  if (indexOffset === 2 && (name.includes('aria') || name.includes('hazel') || name.includes('samantha') || name.includes('jenny'))) {
    score += 18;
  }

  return score;
}

export class SpeechEngine {
  private voices: SpeechSynthesisVoice[] = [];
  private listeners = new Set<() => void>();
  private speakingChangeListeners = new Set<(speaking: boolean) => void>();
  private lastSpokenText = '';
  private lastSpokenAt = 0;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshVoices();
      window.speechSynthesis.addEventListener('voiceschanged', this.handleVoicesChanged);
    }
  }

  private handleVoicesChanged = () => {
    this.refreshVoices();
    this.listeners.forEach((fn) => fn());
  };

  dispose(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.removeEventListener('voiceschanged', this.handleVoicesChanged);
    }
    this.listeners.clear();
    this.speakingChangeListeners.clear();
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  refreshVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return [];
    const list = window.speechSynthesis.getVoices();
    // Sort English voices first for cleaner dropdown selection
    this.voices = [...list].sort((a, b) => {
      const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
      const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
      if (aEn !== bEn) return aEn - bEn;
      return a.name.localeCompare(b.name);
    });
    return this.voices;
  }

  getAvailableVoices(): SpeechSynthesisVoice[] {
    if (this.voices.length === 0) this.refreshVoices();
    return this.voices;
  }

  subscribeVoicesChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  subscribeSpeakingChange(listener: (speaking: boolean) => void): () => void {
    this.speakingChangeListeners.add(listener);
    return () => this.speakingChangeListeners.delete(listener);
  }

  private notifySpeaking(speaking: boolean): void {
    this.speakingChangeListeners.forEach((fn) => fn(speaking));
  }

  buildVoiceProfiles(customVoiceURIs?: Partial<Record<VoiceProfileId, string>>): VoiceProfile[] {
    const available = this.getAvailableVoices();
    const usedURIs = new Set<string>();

    return DEFAULT_PROFILE_TEMPLATES.map((tpl, idx) => {
      const customURI = customVoiceURIs?.[tpl.id];
      let chosen: SpeechSynthesisVoice | undefined;

      if (customURI) {
        chosen = available.find((v) => v.voiceURI === customURI);
      }

      if (!chosen && available.length > 0) {
        const ranked = available
          .map((v) => ({
            voice: v,
            score: scoreVoice(v, tpl.preferredGender, idx) - (usedURIs.has(v.voiceURI) ? 20 : 0),
          }))
          .sort((a, b) => b.score - a.score);
        chosen = ranked[0]?.voice;
      }

      if (chosen) usedURIs.add(chosen.voiceURI);

      return {
        ...tpl,
        voiceURI: chosen?.voiceURI ?? null,
        resolvedVoiceName: chosen?.name ?? 'System Default Voice',
      };
    });
  }

  getVoiceByProfile(
    profileId: VoiceProfileId,
    customVoiceURIs?: Partial<Record<VoiceProfileId, string>>
  ): { profile: VoiceProfile; voice: SpeechSynthesisVoice | null } {
    const profiles = this.buildVoiceProfiles(customVoiceURIs);
    const profile = profiles.find((p) => p.id === profileId) ?? profiles[0];
    const voice = profile.voiceURI
      ? this.getAvailableVoices().find((v) => v.voiceURI === profile.voiceURI) ?? null
      : null;
    return { profile, voice };
  }

  speak(
    text: string,
    settings: SpeechSettings,
    options?: { force?: boolean; profileOverrideId?: VoiceProfileId; interrupt?: boolean }
  ): boolean {
    const trimmed = text.trim();
    if (!trimmed || !this.isSupported()) return false;
    if (settings.muted && !options?.force) return false;

    const now = Date.now();
    // Guard against immediate duplicate utterance spam
    if (!options?.force && trimmed.toLowerCase() === this.lastSpokenText.toLowerCase() && now - this.lastSpokenAt < 1200) {
      return false;
    }

    if (options?.interrupt !== false) {
      window.speechSynthesis.cancel();
    }

    const profileId = options?.profileOverrideId ?? settings.selectedProfileId;
    const { profile, voice } = this.getVoiceByProfile(profileId, settings.customVoiceURIs);

    const utterance = new SpeechSynthesisUtterance(trimmed);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? 'en-US';
    utterance.rate = clamp(options?.profileOverrideId ? profile.defaultRate : settings.rate, 0.5, 1.8);
    utterance.pitch = clamp(options?.profileOverrideId ? profile.defaultPitch : settings.pitch, 0.5, 1.6);
    utterance.volume = 1.0;

    utterance.onstart = () => this.notifySpeaking(true);
    utterance.onend = () => this.notifySpeaking(false);
    utterance.onerror = () => this.notifySpeaking(false);

    this.lastSpokenText = trimmed;
    this.lastSpokenAt = now;

    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      this.notifySpeaking(false);
      return false;
    }
  }

  previewVoice(profileId: VoiceProfileId, settings: SpeechSettings): void {
    const samplePhrases: Record<VoiceProfileId, string> = {
      'voice-1': 'Hello! I am Clara, your friendly sign language voice assistant.',
      'voice-2': 'Hello. I am David, ready to translate your signs clearly.',
      'voice-3': 'Hello there. I am Aria. Thank you for using SignSpeak AI.',
    };
    this.speak(samplePhrases[profileId], settings, {
      force: true,
      profileOverrideId: profileId,
      interrupt: true,
    });
  }

  stop(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
      this.notifySpeaking(false);
    }
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const speechEngine = new SpeechEngine();
