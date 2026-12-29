import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { LiveCameraPanel } from './components/LiveCameraPanel';
import { RecognitionSettings } from './components/RecognitionSettings';
import { SignGuidePanel } from './components/SignGuidePanel';
import { TrainingStudio } from './components/TrainingStudio';
import { TranslationPanel } from './components/TranslationPanel';
import { VoiceControlPanel } from './components/VoiceControlPanel';
import {
  FEATURE_DIM,
  SEQUENCE_LENGTH,
  SIGN_VOCABULARY,
  getSignByLabel,
} from './config/signs';
import { handTracker } from './services/handTracker';
import { modelEngine } from './services/modelEngine';
import { speechEngine } from './services/speechEngine';
import {
  AppTab,
  CameraStatus,
  PredictionResult,
  RecognitionConfig,
  RecognitionStatus,
  SpeechSettings,
  TrainedModelMetadata,
  TrainingSample,
  TranslationEntry,
  VoiceProfileId,
} from './types';
import { drawHandLandmarks, extractFrameFeatures } from './utils/landmarks';
import { RecognitionStabilizer } from './utils/recognitionState';
import {
  clearAllSamples,
  deleteSample,
  deleteSamplesBySign,
  getAllSamples,
  saveSample,
  saveSamplesBulk,
} from './utils/storage';

const SPEECH_STORAGE_KEY = 'signspeak_speech_settings_v1';
const THEME_STORAGE_KEY = 'signspeak_theme_v1';

const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  selectedProfileId: 'voice-1',
  customVoiceURIs: {},
  rate: 1.0,
  pitch: 1.04,
  autoSpeak: true,
  muted: false,
};

const DEFAULT_RECOGNITION_CONFIG: RecognitionConfig = {
  confidenceThreshold: 0.72,
  stabilityFrames: 5,
  speechCooldownMs: 1600,
  autoResetOnHandLeave: true,
  handLeaveFrames: 12,
};

function loadSavedSpeechSettings(): SpeechSettings {
  try {
    const raw = localStorage.getItem(SPEECH_STORAGE_KEY);
    if (!raw) return DEFAULT_SPEECH_SETTINGS;
    return { ...DEFAULT_SPEECH_SETTINGS, ...(JSON.parse(raw) as Partial<SpeechSettings>) };
  } catch {
    return DEFAULT_SPEECH_SETTINGS;
  }
}

export default function App() {
  // Navigation & Theme
  const [activeTab, setActiveTab] = useState<AppTab>('translate');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  // Camera & Hand Tracking state
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('stopped');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [handsCount, setHandsCount] = useState(0);
  const [fps, setFps] = useState(0);
  const [delegate, setDelegate] = useState<'GPU' | 'CPU' | null>(null);
  const [bufferFill, setBufferFill] = useState(0);

  // Recognition & Translation state
  const [recognitionConfig, setRecognitionConfig] = useState<RecognitionConfig>(
    DEFAULT_RECOGNITION_CONFIG
  );
  const [recognitionStatus, setRecognitionStatus] = useState<RecognitionStatus>('idle');
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [stabilityProgress, setStabilityProgress] = useState(0);
  const [latestPrediction, setLatestPrediction] = useState<PredictionResult | null>(null);
  const [phraseTokens, setPhraseTokens] = useState<string[]>([]);
  const [history, setHistory] = useState<TranslationEntry[]>([]);
  const [lastSpokenSentence, setLastSpokenSentence] = useState('');

  // Speech state
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>(loadSavedSpeechSettings);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(() =>
    speechEngine.getAvailableVoices()
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Dataset & Model state
  const [samples, setSamples] = useState<TrainingSample[]>([]);
  const [modelMeta, setModelMeta] = useState<TrainedModelMetadata | null>(null);
  const [selectedTrainSignId, setSelectedTrainSignId] = useState<string>(SIGN_VOCABULARY[0].id);

  // Refs for real-time 30fps loop (avoiding stale closures)
  const streamRef = useRef<MediaStream | null>(null);
  const translateVideoRef = useRef<HTMLVideoElement | null>(null);
  const translateCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trainVideoRef = useRef<HTMLVideoElement | null>(null);
  const trainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeTabRef = useRef<AppTab>(activeTab);
  const cameraStatusRef = useRef<CameraStatus>(cameraStatus);
  const recognitionConfigRef = useRef<RecognitionConfig>(recognitionConfig);
  const speechSettingsRef = useRef<SpeechSettings>(speechSettings);
  const frameBufferRef = useRef<number[][]>([]);
  const latestFrameVecRef = useRef<number[]>(new Array<number>(FEATURE_DIM).fill(0));
  const stabilizerRef = useRef<RecognitionStabilizer>(new RecognitionStabilizer());
  const inferTickRef = useRef(0);
  const fpsCounterRef = useRef({ frames: 0, lastTs: performance.now() });

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  useEffect(() => {
    cameraStatusRef.current = cameraStatus;
  }, [cameraStatus]);
  useEffect(() => {
    recognitionConfigRef.current = recognitionConfig;
  }, [recognitionConfig]);
  useEffect(() => {
    speechSettingsRef.current = speechSettings;
    try {
      localStorage.setItem(SPEECH_STORAGE_KEY, JSON.stringify(speechSettings));
    } catch {
      // Ignore storage errors
    }
  }, [speechSettings]);

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [isDark]);

  // Load saved dataset & model on mount + subscribe to speech voices
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const storedSamples = await getAllSamples();
        if (mounted) setSamples(storedSamples);
      } catch (err) {
        console.warn('Could not read saved samples from IndexedDB:', err);
      }

      const loadedMeta = await modelEngine.tryAutoLoad();
      if (mounted && loadedMeta) {
        setModelMeta(loadedMeta);
      }
    })();

    const unsubVoices = speechEngine.subscribeVoicesChanged(() => {
      setAvailableVoices(speechEngine.getAvailableVoices());
    });
    const unsubSpeaking = speechEngine.subscribeSpeakingChange((speaking) => {
      setIsSpeaking(speaking);
    });

    return () => {
      mounted = false;
      unsubVoices();
      unsubSpeaking();
    };
  }, []);

  // Re-attach live MediaStream when switching between Translate and Train tabs
  useEffect(() => {
    const stream = streamRef.current;
    if (!stream || cameraStatus !== 'active') return;
    const videoEl =
      activeTab === 'translate' ? translateVideoRef.current : activeTab === 'train' ? trainVideoRef.current : null;
    if (videoEl && videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
      videoEl.play().catch(() => {});
    }
  }, [activeTab, cameraStatus]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (translateVideoRef.current) translateVideoRef.current.srcObject = null;
    if (trainVideoRef.current) trainVideoRef.current.srcObject = null;
    translateCanvasRef.current?.getContext('2d')?.clearRect(0, 0, 9999, 9999);
    trainCanvasRef.current?.getContext('2d')?.clearRect(0, 0, 9999, 9999);

    frameBufferRef.current = [];
    stabilizerRef.current.reset();
    setBufferFill(0);
    setHandsCount(0);
    setFps(0);
    setCameraStatus('stopped');
    setRecognitionStatus('idle');
    setActiveLabel(null);
    setConfidence(0);
    setStabilityProgress(0);
  }, []);

  // Clean up camera/tracker on page unmount
  useEffect(() => {
    return () => {
      stopCamera();
      handTracker.dispose();
    };
  }, [stopCamera]);

  const runDetectionLoop = useCallback(() => {
    const loop = (now: number) => {
      if (cameraStatusRef.current !== 'active') return;

      const tab = activeTabRef.current;
      const videoEl =
        tab === 'translate'
          ? translateVideoRef.current
          : tab === 'train'
          ? trainVideoRef.current
          : null;
      const canvasEl =
        tab === 'translate'
          ? translateCanvasRef.current
          : tab === 'train'
          ? trainCanvasRef.current
          : null;

      if (videoEl && videoEl.readyState >= 2) {
        const hands = handTracker.detect(videoEl, now);
        setHandsCount(hands.length);

        // Keep canvas resolution matched to video frame
        if (canvasEl) {
          if (canvasEl.width !== videoEl.videoWidth || canvasEl.height !== videoEl.videoHeight) {
            canvasEl.width = videoEl.videoWidth;
            canvasEl.height = videoEl.videoHeight;
          }
          const ctx = canvasEl.getContext('2d');
          if (ctx) {
            drawHandLandmarks(ctx, hands, canvasEl.width, canvasEl.height);
          }
        }

        // Update latest normalized 134-dim feature vector for both live translation & recording
        const featureVec = extractFrameFeatures(hands);
        latestFrameVecRef.current = featureVec;

        // Track FPS
        fpsCounterRef.current.frames += 1;
        if (now - fpsCounterRef.current.lastTs >= 1000) {
          setFps(fpsCounterRef.current.frames);
          fpsCounterRef.current.frames = 0;
          fpsCounterRef.current.lastTs = now;
        }

        // Real-time inference on the Live Translator tab
        if (tab === 'translate') {
          if (!modelEngine.isReady()) {
            setRecognitionStatus('no_model');
            setBufferFill(0);
          } else if (hands.length === 0) {
            // Hand left frame: decay/clear buffer after grace frames
            const out = stabilizerRef.current.onNoHand(recognitionConfigRef.current);
            setRecognitionStatus(out.status);
            setActiveLabel(null);
            setConfidence(0);
            setStabilityProgress(0);
            if (frameBufferRef.current.length > 0) {
              frameBufferRef.current.shift();
              setBufferFill(frameBufferRef.current.length);
            }
          } else {
            frameBufferRef.current.push(featureVec);
            if (frameBufferRef.current.length > SEQUENCE_LENGTH) {
              frameBufferRef.current.shift();
            }
            setBufferFill(frameBufferRef.current.length);

            if (frameBufferRef.current.length < SEQUENCE_LENGTH) {
              setRecognitionStatus('buffering');
            } else {
              inferTickRef.current += 1;
              // Run neural network every 3 frames for smooth low-latency performance
              if (inferTickRef.current % 3 === 0) {
                const prediction = modelEngine.predict(frameBufferRef.current);
                if (prediction) {
                  setLatestPrediction(prediction);
                  const out = stabilizerRef.current.onPrediction(
                    prediction,
                    recognitionConfigRef.current
                  );
                  setRecognitionStatus(out.status);
                  setActiveLabel(out.activeLabel);
                  setConfidence(out.confidence);
                  setStabilityProgress(out.stabilityProgress);

                  if (out.acceptedNewSign) {
                    const signMeta = getSignByLabel(out.acceptedNewSign.label);
                    const spokenText = signMeta?.spokenText || out.acceptedNewSign.label;
                    const currSpeech = speechSettingsRef.current;

                    let didSpeak = false;
                    if (out.shouldSpeak && currSpeech.autoSpeak && !currSpeech.muted) {
                      didSpeak = speechEngine.speak(spokenText, currSpeech);
                      if (didSpeak) setLastSpokenSentence(spokenText);
                    }

                    const entry: TranslationEntry = {
                      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      signId: out.acceptedNewSign.signId,
                      label: out.acceptedNewSign.label,
                      spokenText,
                      confidence: out.acceptedNewSign.confidence,
                      timestamp: Date.now(),
                      spoken: didSpeak,
                    };

                    setHistory((prev) => [entry, ...prev].slice(0, 50));
                    setPhraseTokens((prev) => [...prev, spokenText]);
                  }
                }
              }
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraStatus('requesting');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('error');
      setCameraError('Your browser does not support webcam access (MediaDevices API).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 960 },
          height: { ideal: 540 },
          facingMode: 'user',
        },
        audio: false,
      });
      streamRef.current = stream;

      setCameraStatus('loading_model');
      await handTracker.initialize();
      setDelegate(handTracker.activeDelegate);

      const videoEl =
        activeTabRef.current === 'translate' ? translateVideoRef.current : trainVideoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
      }

      stabilizerRef.current.reset();
      frameBufferRef.current = [];
      fpsCounterRef.current = { frames: 0, lastTs: performance.now() };
      setCameraStatus('active');
      cameraStatusRef.current = 'active';
      runDetectionLoop();
    } catch (err) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraStatus('error');
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setCameraError(
          'Camera permission was denied. Please allow webcam access in your browser address bar and try again.'
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setCameraError('No webcam device was detected on this computer.');
      } else {
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Failed to start camera or load MediaPipe HandLandmarker.'
        );
      }
    }
  }, [runDetectionLoop]);

  // Voice profiles derived from currently available browser voices
  const voiceProfiles = useMemo(
    () => speechEngine.buildVoiceProfiles(speechSettings.customVoiceURIs),
    [availableVoices, speechSettings.customVoiceURIs]
  );

  const handleSelectProfile = (profileId: VoiceProfileId) => {
    const profile = voiceProfiles.find((p) => p.id === profileId);
    setSpeechSettings((prev) => ({
      ...prev,
      selectedProfileId: profileId,
      rate: profile ? profile.defaultRate : prev.rate,
      pitch: profile ? profile.defaultPitch : prev.pitch,
    }));
  };

  const handlePreviewVoice = (profileId: VoiceProfileId) => {
    handleSelectProfile(profileId);
    speechEngine.previewVoice(profileId, speechSettings);
  };

  const handleSpeakText = (text: string, force = true) => {
    if (!text.trim()) return;
    const ok = speechEngine.speak(text, speechSettings, { force });
    if (ok) setLastSpokenSentence(text);
  };

  const handleReplayLast = () => {
    const target = lastSpokenSentence || phraseTokens.join(' ');
    if (target) {
      speechEngine.speak(target, speechSettings, { force: true });
    }
  };

  // Sample counts per sign ID
  const sampleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of samples) {
      counts[s.signId] = (counts[s.signId] ?? 0) + 1;
    }
    return counts;
  }, [samples]);

  // Dataset handlers
  const handleSaveNewSample = async (sample: TrainingSample) => {
    await saveSample(sample);
    setSamples((prev) => [sample, ...prev]);
  };

  const handleDeleteSample = async (id: string) => {
    await deleteSample(id);
    setSamples((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDeleteSignSamples = async (signId: string) => {
    await deleteSamplesBySign(signId);
    setSamples((prev) => prev.filter((s) => s.signId !== signId));
  };

  const handleClearAllSamples = async () => {
    await clearAllSamples();
    setSamples([]);
  };

  const handleImportSamples = async (incoming: TrainingSample[]) => {
    await saveSamplesBulk(incoming);
    const all = await getAllSamples();
    setSamples(all);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface-light dark:bg-surface-dark text-slate-900 dark:text-slate-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        modelMeta={modelMeta}
        totalSamples={samples.length}
        isSpeaking={isSpeaking}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'translate' && (
          <div className="space-y-6 animate-fade-in">
            {/* Primary Camera + Live Translation row */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
              <div className="xl:col-span-7 flex flex-col">
                <LiveCameraPanel
                  videoRef={translateVideoRef}
                  canvasRef={translateCanvasRef}
                  cameraStatus={cameraStatus}
                  cameraError={cameraError}
                  onStartCamera={startCamera}
                  onStopCamera={stopCamera}
                  handsCount={handsCount}
                  fps={fps}
                  delegate={delegate}
                  bufferFill={bufferFill}
                  recognitionStatus={recognitionStatus}
                  stabilityProgress={stabilityProgress}
                  activeLabel={activeLabel}
                  confidence={confidence}
                  hasTrainedModel={modelMeta !== null}
                  onOpenTrainStudio={() => setActiveTab('train')}
                />
              </div>

              <div className="xl:col-span-5">
                <TranslationPanel
                  currentSignLabel={activeLabel}
                  currentConfidence={confidence}
                  recognitionStatus={recognitionStatus}
                  latestPrediction={latestPrediction}
                  phraseTokens={phraseTokens}
                  history={history}
                  onSpeakPhrase={() => handleSpeakText(phraseTokens.join(' '), true)}
                  onUndoPhraseToken={() => setPhraseTokens((prev) => prev.slice(0, -1))}
                  onClearTranslation={() => {
                    setPhraseTokens([]);
                    setHistory([]);
                    stabilizerRef.current.hardReset();
                    setActiveLabel(null);
                    setConfidence(0);
                    setLatestPrediction(null);
                  }}
                  onSpeakSingle={(text) => handleSpeakText(text, true)}
                  hasTrainedModel={modelMeta !== null}
                />
              </div>
            </div>

            {/* Voice Selection & Speech Synthesis */}
            <VoiceControlPanel
              profiles={voiceProfiles}
              availableVoices={availableVoices}
              settings={speechSettings}
              isSpeaking={isSpeaking}
              lastSentence={lastSpokenSentence || phraseTokens.join(' ')}
              speechSupported={speechEngine.isSupported()}
              onSelectProfile={handleSelectProfile}
              onPreviewVoice={handlePreviewVoice}
              onUpdateSettings={(patch) => setSpeechSettings((prev) => ({ ...prev, ...patch }))}
              onUpdateCustomVoice={(profileId, voiceURI) =>
                setSpeechSettings((prev) => ({
                  ...prev,
                  customVoiceURIs: { ...prev.customVoiceURIs, [profileId]: voiceURI },
                }))
              }
              onReplayLast={handleReplayLast}
            />

            {/* Recognition Stabilization & Threshold Controls */}
            <RecognitionSettings
              config={recognitionConfig}
              onChange={(patch) => setRecognitionConfig((prev) => ({ ...prev, ...patch }))}
            />
          </div>
        )}

        {activeTab === 'train' && (
          <TrainingStudio
            videoRef={trainVideoRef}
            canvasRef={trainCanvasRef}
            cameraStatus={cameraStatus}
            onStartCamera={startCamera}
            onStopCamera={stopCamera}
            handsCount={handsCount}
            selectedSignId={selectedTrainSignId}
            onSelectSignId={setSelectedTrainSignId}
            samples={samples}
            onSaveNewSample={handleSaveNewSample}
            onDeleteSample={handleDeleteSample}
            onDeleteSignSamples={handleDeleteSignSamples}
            onClearAllSamples={handleClearAllSamples}
            onImportSamples={handleImportSamples}
            getLatestFrameVector={() => latestFrameVecRef.current}
            modelMeta={modelMeta}
            onModelUpdated={(meta) => {
              setModelMeta(meta);
              stabilizerRef.current.hardReset();
            }}
          />
        )}

        {activeTab === 'guide' && (
          <SignGuidePanel
            sampleCounts={sampleCounts}
            onPracticeInStudio={(signId) => {
              setSelectedTrainSignId(signId);
              setActiveTab('train');
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-4 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            SignSpeak AI · On-device MediaPipe Tasks Vision + TensorFlow.js + Web Speech API
          </span>
          <span>
            Privacy-first: Webcam frames never leave your browser.
          </span>
        </div>
      </footer>
    </div>
  );
}
