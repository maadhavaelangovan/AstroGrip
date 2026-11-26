import React from 'react';
import { Camera, MousePointer, Hand, AlertTriangle, RefreshCw, Sparkles } from 'lucide-react';
import type { TrackerError } from '../engine/HandTracker';

interface OnboardingOverlayProps {
  isLoading: boolean;
  loadProgress: number;
  loadStatus: string;
  error: TrackerError | null;
  onStartCamera: () => void;
  onSkipCamera: () => void;
  onRetry: () => void;
}

const GESTURE_GUIDE = [
  { icon: '🖐️', name: 'Open Palm', desc: 'Move to rotate view' },
  { icon: '🤏', name: 'Pinch / 2-Hand', desc: 'Zoom in & out, two-hand roll' },
  { icon: '✊', name: 'Fist Grab', desc: 'Drag the solar system in 2D' },
  { icon: '☝️', name: 'Point (0.8s)', desc: 'Hover or pinch-click to focus' },
  { icon: '👍', name: 'Thumbs Up/Down', desc: 'Step simulation time speed' },
  { icon: '✌️', name: 'Peace Sign', desc: 'Reset to solar system overview' },
];

export const OnboardingOverlay: React.FC<OnboardingOverlayProps> = ({
  isLoading,
  loadProgress,
  loadStatus,
  error,
  onStartCamera,
  onSkipCamera,
  onRetry,
}) => {
  return (
    <div className="astro-onboarding fixed inset-0 z-40 flex items-center justify-center bg-[#05070C]/80 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-white/12 bg-[#0b101b]/95 p-6 sm:p-8 shadow-2xl">
        <div className="mb-5">
          <p className="text-xs font-medium tracking-wide text-amber-400">
            Hands-Free 3D Astronomy Explorer
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-white">
            AstroGrip: Solar System in Your Hands
          </h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            Orbit the Sun, inspect planets up close, and control cosmic time using natural webcam
            hand gestures—or switch seamlessly to mouse and keyboard at any time.
          </p>
        </div>

        {/* Mini visual gesture guide */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {GESTURE_GUIDE.map((item) => (
            <div
              key={item.name}
              className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5"
            >
              <span className="text-xl leading-none" aria-hidden="true">
                {item.icon}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100">{item.name}</div>
                <div className="text-xs text-slate-400 truncate">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-amber-300 mb-2">
              <span className="flex items-center gap-2">
                <Hand className="w-4 h-4" />
                {loadStatus || 'Initializing MediaPipe HandLandmarker...'}
              </span>
              <span className="font-mono-tabular">{loadProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-amber-500 transition-all duration-200"
                style={{ width: `${Math.max(8, loadProgress)}%` }}
              />
            </div>
          </div>
        )}

        {/* Friendly error state */}
        {error && !isLoading && (
          <div className="mb-6 rounded-xl border border-rose-500/35 bg-rose-950/40 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-rose-200">{error.title}</h2>
                <p className="mt-1 text-xs text-rose-200/85 leading-relaxed">{error.message}</p>
                {error.canRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Camera &amp; Model
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Primary actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={onStartCamera}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            {isLoading ? 'Starting Camera...' : 'Start with Camera'}
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={onSkipCamera}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-medium text-slate-200 hover:bg-white/[0.09] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MousePointer className="w-4 h-4" />
            Skip Camera, Use Mouse
          </button>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-400">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          Video frames are processed locally on your device and never uploaded.
        </p>
      </div>
    </div>
  );
};
