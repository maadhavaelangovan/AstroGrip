import React from 'react';

interface HandReticleProps {
  active: boolean;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  dwellProgress: number; // 0..1
  hoveredName: string | null;
  holdProgress: number; // 0..1 for timed gestures
  holdActionLabel: string | null;
}

export const HandReticle: React.FC<HandReticleProps> = ({
  active,
  x,
  y,
  dwellProgress,
  hoveredName,
  holdProgress,
  holdActionLabel,
}) => {
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, dwellProgress)));

  return (
    <>
      {active && (
        <div
          className="fixed z-30 pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${x * 100}%`,
            top: `${y * 100}%`,
          }}
        >
          <div className="relative flex items-center justify-center w-12 h-12">
            <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="2.5"
              />
              {dwellProgress > 0.02 && (
                <circle
                  cx="24"
                  cy="24"
                  r={radius}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              )}
            </svg>
            <div
              className={`absolute w-2.5 h-2.5 rounded-full transition-transform ${
                hoveredName ? 'bg-amber-400 scale-125' : 'bg-white'
              }`}
            />
          </div>

          {hoveredName && (
            <div className="mt-1 whitespace-nowrap rounded-md border border-amber-500/45 bg-[#0b101b]/90 px-2 py-0.5 text-center text-[11px] font-semibold text-amber-300 shadow-lg">
              {hoveredName}
            </div>
          )}
        </div>
      )}

      {/* Centered hold indicator for Thumbs / Peace / Palm Exit */}
      {holdActionLabel && holdProgress > 0.05 && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-[#0b101b]/90 px-3.5 py-2 shadow-xl">
          <div className="w-20 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all duration-75"
              style={{ width: `${Math.round(holdProgress * 100)}%` }}
            />
          </div>
          <span className="text-xs font-medium text-amber-200 whitespace-nowrap">
            {holdActionLabel}
          </span>
        </div>
      )}
    </>
  );
};
