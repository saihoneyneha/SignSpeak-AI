export type SignType = 'static' | 'dynamic' | 'neutral';

export interface SignDefinition {
  id: string;
  label: string;
  spokenText: string;
  type: SignType;
  hands: '1 Hand' | '2 Hands' | 'Any';
  category: 'Greeting' | 'Response' | 'Expression' | 'Conversation' | 'System';
  shortCue: string;
  steps: string[];
  tip: string;
  accentColor: string;
  recommendedSamples: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface DetectedHand {
  handedness: 'Left' | 'Right';
  score: number;
  landmarks: Point3D[];
}

export interface TrainingSample {
  id: string;
  label: string;
  signId: string;
  frames: number[][]; // [SEQUENCE_LENGTH][FEATURE_DIM]
  createdAt: string;
  source: 'webcam' | 'imported' | 'python';
  handsPresentRatio: number;
}

export interface DatasetExportPayload {
  schemaVersion: string;
  sequenceLength: number;
  featureDim: number;
  featureSpec: string;
  labels: string[];
  exportedAt: string;
  samples: TrainingSample[];
}

export interface ClassMetrics {
  label: string;
  support: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface ModelEvaluation {
  accuracy: number;
  loss: number;
  testSize: number;
  trainSize: number;
  valSize: number;
  labels: string[];
  confusionMatrix: number[][];
  classMetrics: ClassMetrics[];
  splitNote: string;
}

export interface EpochLog {
  epoch: number;
  loss: number;
  acc: number;
  valLoss: number;
  valAcc: number;
}

export interface TrainedModelMetadata {
  modelId: string;
  name: string;
  source: 'browser-trained' | 'uploaded-tfjs' | 'server-tfjs';
  trainedAt: string;
  labels: string[];
  sequenceLength: number;
  featureDim: number;
  totalSamples: number;
  epochs: number;
  evaluation?: ModelEvaluation;
  history?: EpochLog[];
}

export interface PredictionResult {
  label: string;
  signId: string;
  confidence: number;
  probabilities: Record<string, number>;
  timestamp: number;
}

export type RecognitionStatus =
  | 'idle'
  | 'no_model'
  | 'no_hand'
  | 'buffering'
  | 'analyzing'
  | 'recognized'
  | 'uncertain'
  | 'cooldown'
  | 'neutral';

export interface TranslationEntry {
  id: string;
  signId: string;
  label: string;
  spokenText: string;
  confidence: number;
  timestamp: number;
  spoken: boolean;
}

export interface RecognitionConfig {
  confidenceThreshold: number;
  stabilityFrames: number;
  speechCooldownMs: number;
  autoResetOnHandLeave: boolean;
  handLeaveFrames: number;
}

export type VoiceProfileId = 'voice-1' | 'voice-2' | 'voice-3';

export interface VoiceProfile {
  id: VoiceProfileId;
  name: string;
  subtitle: string;
  description: string;
  preferredGender: 'female' | 'male';
  defaultRate: number;
  defaultPitch: number;
  voiceURI: string | null;
  resolvedVoiceName: string;
}

export interface SpeechSettings {
  selectedProfileId: VoiceProfileId;
  customVoiceURIs: Partial<Record<VoiceProfileId, string>>;
  rate: number;
  pitch: number;
  autoSpeak: boolean;
  muted: boolean;
}

export type AppTab = 'translate' | 'train' | 'guide';

export type CameraStatus = 'stopped' | 'requesting' | 'loading_model' | 'active' | 'error';
