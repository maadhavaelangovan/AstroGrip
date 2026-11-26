import React from 'react';
import { VideoOff } from 'lucide-react';

interface WebcamPreviewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  visible: boolean;
  cameraEnabled: boolean;
  mirrorWebcam: boolean;
  handLost: boolean;
  activeGestureLabel: string;
  onEnableCamera: () => void;
}

export const WebcamPreview: React.FC<WebcamPreviewProps> = ({
  videoRef,
  canvasRef,
  visible,
  cameraEnabled,
  mirrorWebcam,
  handLost,
  activeGestureLabel,
  onEnableCamera,
}) => {
  return (
    <div
      className={`astro-webcam fixed bottom-4 right-4 z-20 w-[220px] rounded-2xl border border-white/15 bg-[#0b101b]/90 shadow-2xl overflow-hidden transition-opacity duration-200 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="relative aspect-[4/3] w-full bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`h-full w-full object-cover ${
            mirrorWebcam ? '-scale-x-100' : ''
          } ${cameraEnabled ? 'opacity-85' : 'opacity-0'}`}
        />
        <canvas
          ref={canvasRef}
          width={220}
          height={165}
          className="absolute inset-0 h-full w-full pointer-events-none"
        />

        {!cameraEnabled && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
            <VideoOff className="w-5 h-5 text-slate-500" />
            <span className="text-[11px] text-slate-400">Camera inactive</span>
            <button
              type="button"
              onClick={onEnableCamera}
              className="rounded-lg bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/30 transition-colors cursor-pointer"
            >
              Enable Camera
            </button>
          </div>
        )}

        {cameraEnabled && handLost && (
          <div className="absolute inset-x-2 bottom-2 rounded-lg bg-black/75 border border-amber-500/35 px-2.5 py-1 text-center text-[11px] font-medium text-amber-200">
            Show your hand
          </div>
        )}
      </div>

      {cameraEnabled && !handLost && (
        <div className="border-t border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 truncate">
          {activeGestureLabel}
        </div>
      )}
    </div>
  );
};
