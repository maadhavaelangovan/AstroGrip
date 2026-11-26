import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Hand, SlidersHorizontal, Clock } from 'lucide-react';
import { TIME_SPEED_STEPS, type SensitivitySettings } from '../config/astroConfig';

interface ControlsPanelProps {
  magnificationPct: number;
  azimuthDeg: number;
  elevationDeg: number;
  timeSpeedIndex: number;
  activeGestureLabel: string;
  handLost: boolean;
  cameraEnabled: boolean;
  sensitivity: SensitivitySettings;
  onSelectTimeSpeed: (index: number) => void;
  onChangeSensitivity: (next: SensitivitySettings) => void;
  onEnableCamera: () => void;
}

const MINI_LEGEND = [
  { icon: '🖐️', gesture: 'Open Palm', action: 'Rotate · Hold 1.5s exit' },
  { icon: '🤏', gesture: 'Pinch', action: 'Zoom in / out' },
  { icon: '🙌', gesture: '2-Hand Spread', action: 'Zoom & roll' },
  { icon: '✊', gesture: 'Fist', action: 'Grab & drag 2D' },
  { icon: '☝️', gesture: 'Point', action: 'Dwell 0.8s / Pinch-click' },
  { icon: '👍👎', gesture: 'Thumbs', action: 'Time speed + / -' },
  { icon: '✌️', gesture: 'Peace Sign', action: 'Reset view' },
];

export const ControlsPanel: React.FC<ControlsPanelProps> = ({
  magnificationPct,
  azimuthDeg,
  elevationDeg,
  timeSpeedIndex,
  activeGestureLabel,
  handLost,
  cameraEnabled,
  sensitivity,
  onSelectTimeSpeed,
  onChangeSensitivity,
  onEnableCamera,
}) => {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 767px)').matches);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="astro-controls fixed left-4 top-20 z-20 flex items-center gap-2 rounded-xl border border-white/12 bg-[#0b101b]/85 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors cursor-pointer"
        aria-label="Expand Controls panel"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
        <span>Controls</span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
      </button>
    );
  }

  return (
    <aside
      aria-label="Controls"
      className="astro-controls astro-controls-expanded fixed left-4 top-20 z-20 w-[268px] max-h-[calc(100vh-170px)] overflow-y-auto astro-scroll rounded-2xl border border-white/12 bg-[#0b101b]/82 p-4 shadow-xl"
    >
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-100">Controls</h2>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          aria-label="Collapse Controls panel"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Live Gesture Readout */}
      <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Hand className="w-3.5 h-3.5 text-amber-400" />
            Active Gesture
          </span>
          {!cameraEnabled && (
            <button
              type="button"
              onClick={onEnableCamera}
              className="text-[11px] font-medium text-amber-400 hover:text-amber-300 underline cursor-pointer"
            >
              Enable Cam
            </button>
          )}
        </div>
        <div className="mt-1 text-xs font-semibold text-amber-300 truncate">
          {cameraEnabled
            ? handLost
              ? 'Show your hand'
              : activeGestureLabel
            : 'Mouse & Keyboard Mode'}
        </div>
      </div>

      {/* View Telemetry */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2">
          <div className="text-[11px] text-slate-400">Magnification</div>
          <div className="mt-0.5 text-sm font-semibold font-mono-tabular text-slate-100">
            {magnificationPct}%
          </div>
        </div>
        <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2">
          <div className="text-[11px] text-slate-400">View Angle</div>
          <div className="mt-0.5 text-sm font-semibold font-mono-tabular text-slate-100">
            {azimuthDeg}° · {elevationDeg}°
          </div>
        </div>
      </div>

      {/* Time Speed Selector */}
      <div className="mt-3.5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            Time Speed
          </span>
          <span className="font-mono-tabular text-amber-300">
            {TIME_SPEED_STEPS[timeSpeedIndex]?.label}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1 rounded-xl bg-black/35 p-1 border border-white/8">
          {TIME_SPEED_STEPS.map((step, idx) => {
            const active = idx === timeSpeedIndex;
            return (
              <button
                key={step.label}
                type="button"
                onClick={() => onSelectTimeSpeed(idx)}
                className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {step.label === 'Paused' ? '0x' : step.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sensitivity Sliders */}
      <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3">
        <div className="text-xs font-medium text-slate-300">Gesture Sensitivity</div>

        <label className="block">
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Rotate</span>
            <span className="font-mono-tabular text-slate-200">
              {sensitivity.rotate.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min="0.4"
            max="2.2"
            step="0.1"
            value={sensitivity.rotate}
            onChange={(e) =>
              onChangeSensitivity({ ...sensitivity, rotate: Number(e.target.value) })
            }
            className="w-full accent-amber-500 cursor-pointer h-1.5 rounded-lg bg-slate-800"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Zoom</span>
            <span className="font-mono-tabular text-slate-200">
              {sensitivity.zoom.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min="0.4"
            max="2.2"
            step="0.1"
            value={sensitivity.zoom}
            onChange={(e) =>
              onChangeSensitivity({ ...sensitivity, zoom: Number(e.target.value) })
            }
            className="w-full accent-amber-500 cursor-pointer h-1.5 rounded-lg bg-slate-800"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Pan / Drag</span>
            <span className="font-mono-tabular text-slate-200">
              {sensitivity.pan.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            min="0.4"
            max="2.2"
            step="0.1"
            value={sensitivity.pan}
            onChange={(e) =>
              onChangeSensitivity({ ...sensitivity, pan: Number(e.target.value) })
            }
            className="w-full accent-amber-500 cursor-pointer h-1.5 rounded-lg bg-slate-800"
          />
        </label>
      </div>

      {/* Mini Gesture Legend */}
      <div className="mt-4 border-t border-white/10 pt-3">
        <div className="text-xs font-medium text-slate-300 mb-2">Gesture Legend</div>
        <div className="space-y-1.5">
          {MINI_LEGEND.map((item) => (
            <div
              key={item.gesture}
              className="flex items-center justify-between text-[11px] gap-2"
            >
              <span className="text-slate-200 whitespace-nowrap">
                <span className="mr-1.5" aria-hidden="true">
                  {item.icon}
                </span>
                {item.gesture}
              </span>
              <span className="text-slate-400 text-right truncate">{item.action}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
