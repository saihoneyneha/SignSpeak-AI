import React from 'react';
import {
  Camera,
  CameraOff,
  Cpu,
  Hand,
  Loader2,
  ShieldAlert,
  Sparkles,
  Activity,
} from 'lucide-react';
import { SEQUENCE_LENGTH } from '../config/signs';
import { CameraStatus, RecognitionStatus } from '../types';

interface LiveCameraPanelProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  onStartCamera: () => void;
  onStopCamera: () => void;
  handsCount: number;
  fps: number;
  delegate: 'GPU' | 'CPU' | null;
  bufferFill: number;
  recognitionStatus: RecognitionStatus;
  stabilityProgress: number;
  activeLabel: string | null;
  confidence: number;
  hasTrainedModel: boolean;
  onOpenTrainStudio: () => void;
}

const RECOGNITION_BADGE: Record<
  RecognitionStatus,
  { text: string; className: string }
> = {
  idle: {
    text: 'Idle',
    className: 'bg-slate-500/20 text-slate-200 border-slate-400/30',
  },
  no_model: {
    text: 'Tracking Only (No Model)',
    className: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
  no_hand: {
    text: 'Waiting for Hand',
    className: 'bg-slate-600/40 text-slate-200 border-slate-400/30',
  },
  buffering: {
    text: 'Capturing Motion…',
    className: 'bg-sky-500/25 text-sky-100 border-sky-400/40',
  },
  analyzing: {
    text: 'Stabilizing Sign…',
    className: 'bg-indigo-500/25 text-indigo-100 border-indigo-400/40',
  },
  recognized: {
    text: 'Sign Recognized',
    className: 'bg-emerald-500/25 text-emerald-100 border-emerald-400/50',
  },
  uncertain: {
    text: 'Low Confidence / Unknown',
    className: 'bg-orange-500/25 text-orange-100 border-orange-400/40',
  },
  cooldown: {
    text: 'Cooldown…',
    className: 'bg-cyan-500/25 text-cyan-100 border-cyan-400/40',
  },
  neutral: {
    text: 'Neutral Pose',
    className: 'bg-slate-500/30 text-slate-200 border-slate-400/30',
  },
};

export const LiveCameraPanel: React.FC<LiveCameraPanelProps> = ({
  videoRef,
  canvasRef,
  cameraStatus,
  cameraError,
  onStartCamera,
  onStopCamera,
  handsCount,
  fps,
  delegate,
  bufferFill,
  recognitionStatus,
  stabilityProgress,
  activeLabel,
  confidence,
  hasTrainedModel,
  onOpenTrainStudio,
}) => {
  const isRunning = cameraStatus === 'active';
  const isBusy = cameraStatus === 'requesting' || cameraStatus === 'loading_model';
  const badge = RECOGNITION_BADGE[recognitionStatus];
  const bufferPct = Math.min(100, Math.round((bufferFill / SEQUENCE_LENGTH) * 100));

  return (
    <section className="card overflow-hidden flex flex-col">
      {/* Panel Header */}
      <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-2.5 h-2.5 rounded-full transition-colors ${
              isRunning
                ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse'
                : isBusy
                ? 'bg-amber-400 animate-pulse'
                : cameraStatus === 'error'
                ? 'bg-red-500'
                : 'bg-slate-400 dark:bg-slate-600'
            }`}
          />
          <h2 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
            Live Camera & Hand Tracking
          </h2>
          <span className="badge bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]">
            {isRunning
              ? 'Camera On'
              : cameraStatus === 'requesting'
              ? 'Requesting Permission…'
              : cameraStatus === 'loading_model'
              ? 'Loading MediaPipe…'
              : cameraStatus === 'error'
              ? 'Error'
              : 'Camera Off'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isRunning && (
            <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1">
              <span className="flex items-center gap-1">
                <Activity className="w-3.5 h-3.5 text-brand-500" />
                {fps} FPS
              </span>
              {delegate && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {delegate}
                </span>
              )}
            </div>
          )}

          {isRunning ? (
            <button
              onClick={onStopCamera}
              className="btn-secondary !py-1.5 !px-3.5 !text-xs text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <CameraOff className="w-3.5 h-3.5" />
              Stop Camera
            </button>
          ) : (
            <button
              onClick={onStartCamera}
              disabled={isBusy}
              className="btn-primary !py-1.5 !px-3.5 !text-xs"
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              {isBusy ? 'Initializing…' : 'Start Camera'}
            </button>
          )}
        </div>
      </div>

      {/* Video Stage */}
      <div className="relative aspect-[16/10] bg-slate-950 overflow-hidden select-none">
        {/* Mirrored webcam video */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-300 ${
            isRunning ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Mirrored MediaPipe skeleton overlay */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none"
        />

        {/* Top overlay pills when running */}
        {isRunning && (
          <div className="absolute top-3.5 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className={`badge border backdrop-blur-md ${badge.className}`}>
              <span>{badge.text}</span>
            </div>

            <div className="flex items-center gap-2">
              <div
                className={`badge border backdrop-blur-md ${
                  handsCount > 0
                    ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/40'
                    : 'bg-slate-900/60 text-slate-300 border-slate-600/40'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>
                  {handsCount === 0
                    ? 'No Hand Detected'
                    : `${handsCount} Hand${handsCount > 1 ? 's' : ''}`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Bottom live HUD overlay when active & model present */}
        {isRunning && hasTrainedModel && activeLabel && recognitionStatus !== 'no_hand' && (
          <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-3 pointer-events-none">
            <div className="rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/10 px-3.5 py-2 text-white">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm">{activeLabel}</span>
                <span className="text-xs font-mono text-emerald-300">
                  {Math.round(confidence * 100)}%
                </span>
              </div>
              {recognitionStatus === 'analyzing' && (
                <div className="mt-1.5 w-36 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-brand-400 transition-all duration-100"
                    style={{ width: `${Math.round(stabilityProgress * 100)}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Idle / Error placeholder */}
        {!isRunning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900">
            {isBusy ? (
              <>
                <div className="w-16 h-16 rounded-2xl bg-brand-500/15 border border-brand-500/30 flex items-center justify-center mb-4">
                  <Loader2 className="w-8 h-8 text-brand-400 animate-spin" />
                </div>
                <p className="font-semibold text-white text-base">
                  {cameraStatus === 'requesting'
                    ? 'Waiting for webcam permission…'
                    : 'Loading MediaPipe Hand Landmarker…'}
                </p>
                <p className="text-xs text-slate-400 mt-1.5 max-w-sm">
                  First-time loading downloads the real-time 21-point hand tracking model (~7 MB).
                </p>
              </>
            ) : cameraStatus === 'error' ? (
              <>
                <div className="w-16 h-16 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center mb-4">
                  <ShieldAlert className="w-8 h-8 text-red-400" />
                </div>
                <p className="font-semibold text-white text-base">Unable to Access Camera</p>
                <p className="text-xs text-red-300/90 mt-1.5 max-w-md">{cameraError}</p>
                <button onClick={onStartCamera} className="btn-primary mt-5 !text-xs">
                  <Camera className="w-4 h-4" />
                  Try Again
                </button>
              </>
            ) : (
              <>
                <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center mb-4 shadow-inner">
                  <Camera className="w-8 h-8 text-brand-400" />
                </div>
                <h3 className="font-bold text-white text-lg">Ready for Real-Time Tracking</h3>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-md leading-relaxed">
                  Click <strong className="text-slate-200">Start Camera</strong> to enable your
                  webcam with live 2-hand MediaPipe landmark extraction and sequential ASL gesture
                  recognition.
                </p>
                <button onClick={onStartCamera} className="btn-primary mt-5">
                  <Camera className="w-4 h-4" />
                  Start Camera
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Footer: Sequence buffer meter + honest untrained notice */}
      <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Temporal Frame Buffer
            </span>
            <span className="font-mono text-[11px]">
              {bufferFill}/{SEQUENCE_LENGTH} frames
            </span>
          </div>
          <div className="flex-1 max-w-[220px] h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-150 ${
                bufferFill >= SEQUENCE_LENGTH ? 'bg-brand-500' : 'bg-sky-500'
              }`}
              style={{ width: `${bufferPct}%` }}
            />
          </div>
        </div>

        {!hasTrainedModel && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">No trained model loaded yet.</span>{' '}
                <span>
                  Hand tracking is live, and live classification turns on once you collect samples
                  and train in the Studio (or import a trained TF.js / Python model).
                </span>
              </div>
            </div>
            <button
              onClick={onOpenTrainStudio}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors shrink-0"
            >
              <Cpu className="w-3.5 h-3.5" />
              Open Train Studio
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
