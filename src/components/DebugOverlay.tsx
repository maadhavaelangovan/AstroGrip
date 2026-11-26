import React from 'react';

interface DebugOverlayProps {
  visible: boolean;
  renderFps: number;
  trackingFps: number;
  cameraEnabled: boolean;
}

export const DebugOverlay: React.FC<DebugOverlayProps> = ({
  visible,
  renderFps,
  trackingFps,
  cameraEnabled,
}) => {
  if (!visible) return null;

  return (
    <div className="fixed top-4 right-4 z-30 rounded-xl border border-white/12 bg-[#0b101b]/88 px-3.5 py-2 text-xs font-mono-tabular text-slate-200 shadow-lg">
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Render FPS</span>
        <span className={renderFps < 30 ? 'text-rose-400 font-semibold' : 'text-amber-300 font-semibold'}>
          {renderFps}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 mt-0.5">
        <span className="text-slate-400">Hand Track FPS</span>
        <span className="text-slate-100 font-semibold">
          {cameraEnabled ? trackingFps : 'Off'}
        </span>
      </div>
    </div>
  );
};
