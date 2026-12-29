import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Circle,
  Cpu,
  Download,
  Loader2,
  Play,
  Square,
  Trash2,
  Upload,
  AlertTriangle,
  Database,
} from 'lucide-react';
import {
  ALL_TRAINING_CLASSES,
  FEATURE_DIM,
  FEATURE_SPEC,
  SEQUENCE_LENGTH,
} from '../config/signs';
import { modelEngine } from '../services/modelEngine';
import {
  CameraStatus,
  DatasetExportPayload,
  EpochLog,
  ModelEvaluation,
  TrainedModelMetadata,
  TrainingSample,
} from '../types';
import { computeHandsPresentRatio, drawFeatureFramePreview } from '../utils/landmarks';
import { TrainingChart } from './TrainingChart';

interface TrainingStudioProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  cameraStatus: CameraStatus;
  onStartCamera: () => void;
  onStopCamera: () => void;
  handsCount: number;
  selectedSignId: string;
  onSelectSignId: (id: string) => void;
  samples: TrainingSample[];
  onSaveNewSample: (sample: TrainingSample) => Promise<void>;
  onDeleteSample: (id: string) => Promise<void>;
  onDeleteSignSamples: (signId: string) => Promise<void>;
  onClearAllSamples: () => Promise<void>;
  onImportSamples: (samples: TrainingSample[]) => Promise<void>;
  getLatestFrameVector: () => number[];
  modelMeta: TrainedModelMetadata | null;
  onModelUpdated: (meta: TrainedModelMetadata | null) => void;
}

const SampleMiniPlayer: React.FC<{ sample: TrainingSample; onDelete: () => void }> = ({
  sample,
  onDelete,
}) => {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!playing) {
      drawFeatureFramePreview(ctx, sample.frames[Math.floor(sample.frames.length / 2)], canvas.width, canvas.height);
      return;
    }

    let frameIdx = 0;
    const timer = window.setInterval(() => {
      drawFeatureFramePreview(ctx, sample.frames[frameIdx], canvas.width, canvas.height);
      frameIdx = (frameIdx + 1) % sample.frames.length;
    }, 55);

    return () => window.clearInterval(timer);
  }, [playing, sample]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2 flex flex-col gap-1.5">
      <canvas
        ref={miniCanvasRef}
        width={136}
        height={84}
        className="w-full rounded-lg bg-slate-900 cursor-pointer"
        onClick={() => setPlaying((p) => !p)}
        title="Click to replay recorded landmarks"
      />
      <div className="flex items-center justify-between text-[10px] px-0.5">
        <button
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400"
        >
          {playing ? <Square className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
          {Math.round(sample.handsPresentRatio * 100)}% hand
        </button>
        <button
          onClick={onDelete}
          className="text-slate-400 hover:text-red-500 transition-colors"
          title="Delete sample"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export const TrainingStudio: React.FC<TrainingStudioProps> = ({
  videoRef,
  canvasRef,
  cameraStatus,
  onStartCamera,
  onStopCamera,
  handsCount,
  selectedSignId,
  onSelectSignId,
  samples,
  onSaveNewSample,
  onDeleteSample,
  onDeleteSignSamples,
  onClearAllSamples,
  onImportSamples,
  getLatestFrameVector,
  modelMeta,
  onModelUpdated,
}) => {
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Training hyperparameters
  const [epochs, setEpochs] = useState(35);
  const [batchSize, setBatchSize] = useState(16);
  const [augmentMultiplier, setAugmentMultiplier] = useState(2);
  const [isTraining, setIsTraining] = useState(false);
  const [trainHistory, setTrainHistory] = useState<EpochLog[]>(modelMeta?.history ?? []);
  const [evaluation, setEvaluation] = useState<ModelEvaluation | null>(
    modelMeta?.evaluation ?? null
  );

  // Model upload refs
  const modelJsonRef = useRef<HTMLInputElement | null>(null);
  const datasetInputRef = useRef<HTMLInputElement | null>(null);

  const selectedSign =
    ALL_TRAINING_CLASSES.find((s) => s.id === selectedSignId) ?? ALL_TRAINING_CLASSES[0];

  const countsBySignId: Record<string, number> = {};
  for (const s of samples) {
    countsBySignId[s.signId] = (countsBySignId[s.signId] ?? 0) + 1;
  }

  const selectedSamples = samples.filter((s) => s.signId === selectedSign.id);
  const trainableClasses = Object.values(countsBySignId).filter((c) => c >= 3).length;
  const canTrain = trainableClasses >= 2 && !isTraining;

  // Capture a single SEQUENCE_LENGTH clip using real live MediaPipe landmarks
  const startRecordingSequence = () => {
    if (cameraStatus !== 'active' || isRecording || countdown !== null) return;
    setErrorMessage(null);
    setStatusMessage(`Get ready to sign "${selectedSign.label}"…`);

    let remaining = 2;
    setCountdown(remaining);
    const cdTimer = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
      } else {
        window.clearInterval(cdTimer);
        setCountdown(null);
        runCaptureLoop();
      }
    }, 650);
  };

  const runCaptureLoop = () => {
    setIsRecording(true);
    setRecordProgress(0);
    setStatusMessage(`Recording "${selectedSign.label}" (${SEQUENCE_LENGTH} frames)…`);

    const capturedFrames: number[][] = [];
    const capTimer = window.setInterval(async () => {
      const vec = getLatestFrameVector();
      capturedFrames.push([...vec]);
      setRecordProgress(capturedFrames.length);

      if (capturedFrames.length >= SEQUENCE_LENGTH) {
        window.clearInterval(capTimer);
        setIsRecording(false);
        const handsPresentRatio = computeHandsPresentRatio(capturedFrames);

        if (selectedSign.id !== 'neutral' && handsPresentRatio < 0.35) {
          setErrorMessage(
            `Only ${Math.round(handsPresentRatio * 100)}% of frames had a visible hand. Keep your hand(s) inside the frame and record again.`
          );
          setStatusMessage(null);
          return;
        }

        const sample: TrainingSample = {
          id: `${selectedSign.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          signId: selectedSign.id,
          label: selectedSign.label,
          frames: capturedFrames,
          createdAt: new Date().toISOString(),
          source: 'webcam',
          handsPresentRatio,
        };

        await onSaveNewSample(sample);
        setStatusMessage(
          `Saved sequence #${(countsBySignId[selectedSign.id] ?? 0) + 1} for "${selectedSign.label}" (${Math.round(handsPresentRatio * 100)}% hand visibility).`
        );
      }
    }, 45);
  };

  const handleTrainModel = async () => {
    setErrorMessage(null);
    setStatusMessage('Preparing stratified train/val/test split & starting TensorFlow.js training…');
    setIsTraining(true);
    setTrainHistory([]);

    try {
      const result = await modelEngine.train(samples, {
        epochs,
        batchSize,
        learningRate: 0.0015,
        augmentMultiplier,
        onEpochEnd: (log, total) => {
          setTrainHistory((prev) => [...prev, log]);
          setStatusMessage(
            `Training epoch ${log.epoch}/${total} · Val Acc ${Math.round(log.valAcc * 100)}% · Loss ${log.loss.toFixed(3)}`
          );
        },
      });
      setEvaluation(result.evaluation);
      onModelUpdated(result.metadata);
      setStatusMessage(
        `Model trained & activated! Held-out test accuracy: ${Math.round(result.evaluation.accuracy * 100)}% (${result.evaluation.testSize} test samples).`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Training failed.');
      setStatusMessage(null);
    } finally {
      setIsTraining(false);
    }
  };

  const handleExportDataset = () => {
    const payload: DatasetExportPayload = {
      schemaVersion: '1.0',
      sequenceLength: SEQUENCE_LENGTH,
      featureDim: FEATURE_DIM,
      featureSpec: FEATURE_SPEC,
      labels: ALL_TRAINING_CLASSES.map((s) => s.label),
      exportedAt: new Date().toISOString(),
      samples,
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signspeak-dataset-${samples.length}samples.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportDatasetFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DatasetExportPayload;
      if (!Array.isArray(parsed.samples) || parsed.samples.length === 0) {
        throw new Error('JSON file does not contain a valid non-empty "samples" array.');
      }
      const valid = parsed.samples.filter(
        (s) =>
          Array.isArray(s.frames) &&
          s.frames.length === SEQUENCE_LENGTH &&
          s.frames[0]?.length === FEATURE_DIM
      );
      if (valid.length === 0) {
        throw new Error(
          `No samples matched expected shape [${SEQUENCE_LENGTH} × ${FEATURE_DIM}].`
        );
      }
      await onImportSamples(valid);
      setStatusMessage(`Imported ${valid.length} valid landmark sequences.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to import dataset.');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportModelFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setErrorMessage(null);
    try {
      const modelJson = files.find((f) => f.name.endsWith('.json') && !f.name.includes('label'));
      const labelsJson = files.find((f) => f.name.toLowerCase().includes('label') && f.name.endsWith('.json'));
      const weightsFiles = files.filter((f) => f.name.endsWith('.bin'));
      if (!modelJson || !labelsJson || weightsFiles.length === 0) {
        throw new Error('Select all 3 files together: model.json, *.weights.bin, and labels.json.');
      }
      const meta = await modelEngine.importModelFiles(modelJson, weightsFiles, labelsJson);
      onModelUpdated(meta);
      setEvaluation(meta.evaluation ?? null);
      setStatusMessage(`Imported & activated model (${meta.labels.length} classes).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to import model files.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportModel = async () => {
    try {
      await modelEngine.exportModelFiles();
      setStatusMessage('Exported signspeak_model.json, weights, and labels.json.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Model export failed.');
    }
  };

  const handleResetModel = async () => {
    await modelEngine.clearSavedModel();
    onModelUpdated(null);
    setEvaluation(null);
    setTrainHistory([]);
    setStatusMessage('Cleared active model from browser storage.');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Studio Overview Banner */}
      <div className="card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-brand-500" />
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Dataset Collection &amp; Training Studio
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Record real 30-frame 2-hand landmark sequences from your webcam, inspect every clip,
            and train a genuine <strong className="text-slate-700 dark:text-slate-200">Conv1D + GRU</strong>{' '}
            sequence model directly in TensorFlow.js—or export JSON to train in Python TensorFlow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={datasetInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImportDatasetFile}
          />
          <button
            onClick={() => datasetInputRef.current?.click()}
            className="btn-secondary !py-1.5 !px-3 !text-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Dataset
          </button>
          <button
            onClick={handleExportDataset}
            disabled={samples.length === 0}
            className="btn-secondary !py-1.5 !px-3 !text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON ({samples.length})
          </button>
          <input
            ref={modelJsonRef}
            type="file"
            multiple
            accept=".json,.bin"
            className="hidden"
            onChange={handleImportModelFiles}
          />
          <button
            onClick={() => modelJsonRef.current?.click()}
            className="btn-secondary !py-1.5 !px-3 !text-xs"
            title="Select model.json, weights.bin, and labels.json together"
          >
            <Upload className="w-3.5 h-3.5" />
            Load TF.js Model
          </button>
        </div>
      </div>

      {/* Feedback alerts */}
      {errorMessage && (
        <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
      {statusMessage && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Main 2-column Collector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Sign Class Selector */}
        <div className="xl:col-span-4 card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Sign Classes ({ALL_TRAINING_CLASSES.length})
            </h3>
            <button
              onClick={onClearAllSamples}
              disabled={samples.length === 0}
              className="text-[11px] font-medium text-slate-400 hover:text-red-500 disabled:opacity-40"
            >
              Clear All
            </button>
          </div>

          <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
            {ALL_TRAINING_CLASSES.map((sign) => {
              const count = countsBySignId[sign.id] ?? 0;
              const selected = sign.id === selectedSign.id;
              const ready = count >= 3;
              const pct = Math.min(100, Math.round((count / sign.recommendedSamples) * 100));

              return (
                <button
                  key={sign.id}
                  onClick={() => onSelectSignId(sign.id)}
                  className={`w-full text-left rounded-xl border px-3 py-2.5 transition-all ${
                    selected
                      ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/10 ring-1 ring-brand-500/30'
                      : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sign.accentColor }}
                      />
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {sign.label}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold shrink-0 ${
                        ready
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {count}/{sign.recommendedSamples}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: ready ? '#10b981' : sign.accentColor,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Webcam Capture + Recorded Samples */}
        <div className="xl:col-span-8 space-y-6">
          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Recording Target
                </p>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  {selectedSign.label}{' '}
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    ({selectedSign.type} · {selectedSign.hands})
                  </span>
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {cameraStatus === 'active' ? (
                  <>
                    <button
                      onClick={startRecordingSequence}
                      disabled={isRecording || countdown !== null}
                      className="btn-primary !py-2 !px-4 !text-xs bg-red-600 hover:bg-red-500"
                    >
                      <Circle className="w-3.5 h-3.5 fill-current" />
                      {countdown !== null
                        ? `Starting in ${countdown}…`
                        : isRecording
                        ? `Recording ${recordProgress}/${SEQUENCE_LENGTH}`
                        : `Record Sample (${SEQUENCE_LENGTH} frames)`}
                    </button>
                    <button
                      onClick={onStopCamera}
                      className="btn-secondary !py-2 !px-3 !text-xs"
                      title="Stop camera"
                    >
                      <CameraOff className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    onClick={onStartCamera}
                    className="btn-primary !py-2 !px-4 !text-xs"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Start Camera to Record
                  </button>
                )}
              </div>
            </div>

            <div className="relative aspect-[16/9] max-h-[360px] w-full bg-slate-950 overflow-hidden">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover -scale-x-100 ${
                  cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none"
              />

              {countdown !== null && (
                <div className="absolute inset-0 bg-slate-950/45 flex items-center justify-center">
                  <span className="text-7xl font-black text-white drop-shadow-lg animate-ping">
                    {countdown}
                  </span>
                </div>
              )}

              {isRecording && (
                <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-3">
                  <span className="badge bg-red-600/90 text-white border border-red-400">
                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    REC {recordProgress}/{SEQUENCE_LENGTH}
                  </span>
                  <div className="flex-1 max-w-[200px] h-2 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-red-500 transition-all"
                      style={{ width: `${(recordProgress / SEQUENCE_LENGTH) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {cameraStatus !== 'active' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                  <Camera className="w-10 h-10 mb-2 text-slate-600" />
                  <p className="text-sm font-semibold text-slate-200">
                    Enable your webcam to capture real hand landmarks
                  </p>
                  <p className="text-xs mt-1 max-w-sm">{selectedSign.shortCue}</p>
                </div>
              )}

              {cameraStatus === 'active' && !isRecording && (
                <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-slate-950/70 backdrop-blur-md px-3.5 py-2 text-xs text-slate-200 flex items-center justify-between gap-3">
                  <span className="truncate">{selectedSign.shortCue}</span>
                  <span
                    className={`font-mono shrink-0 ${
                      handsCount > 0 ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {handsCount > 0 ? `${handsCount} hand(s) ready` : 'No hand in view'}
                  </span>
                </div>
              )}
            </div>

            {/* Recorded clips for selected sign */}
            <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Saved Clips for &ldquo;{selectedSign.label}&rdquo; ({selectedSamples.length})
                </h4>
                {selectedSamples.length > 0 && (
                  <button
                    onClick={() => onDeleteSignSamples(selectedSign.id)}
                    className="text-[11px] font-medium text-red-500 hover:underline"
                  >
                    Clear Class
                  </button>
                )}
              </div>

              {selectedSamples.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">
                  No sequences recorded for {selectedSign.label} yet. Click Record Sample above and
                  vary your speed, distance, and angle slightly across samples.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-[190px] overflow-y-auto pr-1">
                  {selectedSamples.map((s) => (
                    <SampleMiniPlayer
                      key={s.id}
                      sample={s}
                      onDelete={() => onDeleteSample(s.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Model Training & Evaluation Panel */}
      <section className="card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-brand-500" />
              Train &amp; Evaluate Model (TensorFlow.js)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {trainableClasses} class(es) meet the minimum of 3 samples · {samples.length} total
              sequences in IndexedDB.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {modelMeta && (
              <>
                <button
                  onClick={handleExportModel}
                  className="btn-secondary !py-2 !px-3 !text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Model
                </button>
                <button
                  onClick={handleResetModel}
                  className="btn-secondary !py-2 !px-3 !text-xs text-red-600 dark:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Unload
                </button>
              </>
            )}

            {isTraining ? (
              <button
                onClick={() => modelEngine.requestStopTraining()}
                className="btn-secondary !py-2 !px-4 !text-xs text-amber-600 dark:text-amber-400"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Stop After Epoch
              </button>
            ) : (
              <button
                onClick={handleTrainModel}
                disabled={!canTrain}
                className="btn-primary !py-2 !px-5 !text-xs"
              >
                <Cpu className="w-4 h-4" />
                Train Model Now
              </button>
            )}
          </div>
        </div>

        {/* Hyperparameters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800/80 p-4">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Epochs</span>
              <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
                {epochs}
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={80}
              step={5}
              value={epochs}
              disabled={isTraining}
              onChange={(e) => setEpochs(parseInt(e.target.value, 10))}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Batch Size</span>
              <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
                {batchSize}
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={32}
              step={8}
              value={batchSize}
              disabled={isTraining}
              onChange={(e) => setBatchSize(parseInt(e.target.value, 10))}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Train Augmentation (×)
              </span>
              <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
                +{augmentMultiplier}×
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={4}
              step={1}
              value={augmentMultiplier}
              disabled={isTraining}
              onChange={(e) => setAugmentMultiplier(parseInt(e.target.value, 10))}
              className="w-full"
            />
          </div>
        </div>

        {/* Live Charts */}
        <TrainingChart history={trainHistory} />

        {/* Evaluation Metrics & Confusion Matrix */}
        {evaluation && (
          <div className="space-y-4 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Test Set Evaluation
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {evaluation.splitNote}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-center">
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Test Accuracy
                  </p>
                  <p className="text-lg font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                    {Math.round(evaluation.accuracy * 100)}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-center">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Split</p>
                  <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200 mt-0.5">
                    {evaluation.trainSize} / {evaluation.valSize} / {evaluation.testSize}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Per-class Precision/Recall/F1 */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2">Sign Class</th>
                      <th className="px-3 py-2 text-right">Support</th>
                      <th className="px-3 py-2 text-right">Precision</th>
                      <th className="px-3 py-2 text-right">Recall</th>
                      <th className="px-3 py-2 text-right">F1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {evaluation.classMetrics.map((m) => (
                      <tr key={m.label}>
                        <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">
                          {m.label}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{m.support}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          {Math.round(m.precision * 100)}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {Math.round(m.recall * 100)}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-brand-600 dark:text-brand-400">
                          {Math.round(m.f1 * 100)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Confusion Matrix */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Confusion Matrix (Rows = Actual, Cols = Predicted)
                </p>
                <table className="text-[10px] font-mono w-full border-collapse">
                  <thead>
                    <tr>
                      <th className="p-1 text-left text-slate-400">↓/→</th>
                      {evaluation.labels.map((l) => (
                        <th key={l} className="p-1 text-center text-slate-500 truncate max-w-[44px]" title={l}>
                          {l.slice(0, 3)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {evaluation.confusionMatrix.map((row, rIdx) => (
                      <tr key={evaluation.labels[rIdx]}>
                        <td className="p-1 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap pr-2">
                          {evaluation.labels[rIdx].slice(0, 8)}
                        </td>
                        {row.map((val, cIdx) => {
                          const isDiag = rIdx === cIdx;
                          return (
                            <td
                              key={cIdx}
                              className={`p-1 text-center rounded ${
                                val > 0 && isDiag
                                  ? 'bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 font-bold'
                                  : val > 0
                                  ? 'bg-red-500/20 text-red-700 dark:text-red-300 font-bold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
