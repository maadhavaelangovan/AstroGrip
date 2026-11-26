import React from 'react';
import {
  Orbit,
  Tag,
  Moon,
  Sparkles,
  CircleDot,
  Ruler,
  Sun,
  FlipHorizontal,
  Video,
  PauseCircle,
  EyeOff,
  Eye,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';
import type { SceneToggles } from '../engine/SceneManager';

interface BottomToolbarProps {
  toggles: SceneToggles;
  mirrorWebcam: boolean;
  showWebcamPreview: boolean;
  hudHidden: boolean;
  onToggle: (key: keyof SceneToggles) => void;
  onToggleMirrorWebcam: () => void;
  onToggleShowWebcam: () => void;
  onToggleHudHidden: () => void;
}

export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  toggles,
  mirrorWebcam,
  showWebcamPreview,
  hudHidden,
  onToggle,
  onToggleMirrorWebcam,
  onToggleShowWebcam,
  onToggleHudHidden,
}) => {
  const [settingsOpen, setSettingsOpen] = React.useState(false);

  if (hudHidden) {
    return (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30">
        <button
          type="button"
          onClick={onToggleHudHidden}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0b101b]/88 px-4 py-2 text-xs font-medium text-slate-200 hover:border-amber-500/45 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-amber-400" />
          Show HUD
        </button>
      </div>
    );
  }

  const items: Array<{
    key: string;
    label: string;
    active: boolean;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      key: 'orbits',
      label: 'Orbits',
      active: toggles.showOrbits,
      icon: <Orbit className="w-3.5 h-3.5" />,
      onClick: () => onToggle('showOrbits'),
    },
    {
      key: 'labels',
      label: 'Labels',
      active: toggles.showLabels,
      icon: <Tag className="w-3.5 h-3.5" />,
      onClick: () => onToggle('showLabels'),
    },
    {
      key: 'moons',
      label: 'Moons',
      active: toggles.showMoons,
      icon: <Moon className="w-3.5 h-3.5" />,
      onClick: () => onToggle('showMoons'),
    },
    {
      key: 'belt',
      label: 'Asteroid Belt',
      active: toggles.showAsteroidBelt,
      icon: <CircleDot className="w-3.5 h-3.5" />,
      onClick: () => onToggle('showAsteroidBelt'),
    },
    {
      key: 'pluto',
      label: 'Pluto',
      active: toggles.showPluto,
      icon: <Sparkles className="w-3.5 h-3.5" />,
      onClick: () => onToggle('showPluto'),
    },
    {
      key: 'scale',
      label: toggles.scaleMode === 'explorer' ? 'Scale: Explorer' : 'Scale: True-Size',
      active: toggles.scaleMode === 'true-size',
      icon: <Ruler className="w-3.5 h-3.5" />,
      onClick: () => onToggle('scaleMode'),
    },
    {
      key: 'bloom',
      label: 'Bloom',
      active: toggles.enableBloom,
      icon: <Sun className="w-3.5 h-3.5" />,
      onClick: () => onToggle('enableBloom'),
    },
    {
      key: 'mirror',
      label: 'Mirror Cam',
      active: mirrorWebcam,
      icon: <FlipHorizontal className="w-3.5 h-3.5" />,
      onClick: onToggleMirrorWebcam,
    },
    {
      key: 'webcam',
      label: 'Webcam',
      active: showWebcamPreview,
      icon: <Video className="w-3.5 h-3.5" />,
      onClick: onToggleShowWebcam,
    },
    {
      key: 'motion',
      label: 'Reduce Motion',
      active: toggles.reduceMotion,
      icon: <PauseCircle className="w-3.5 h-3.5" />,
      onClick: () => onToggle('reduceMotion'),
    },
  ];

  return (
    <div className="astro-toolbar fixed inset-x-2 bottom-2 z-20 flex flex-col items-center gap-1.5 md:right-auto md:left-1/2 md:bottom-4 md:-translate-x-1/2 md:max-w-[96vw]">
      {/* Scale disclaimer note */}
      <div className="text-[11px] text-slate-400 text-center px-3">
        {toggles.scaleMode === 'explorer'
          ? 'Sizes and distances not to scale · Orbits shown as circles'
          : 'Planet radii to true scale · Sun (~109x Earth) & distances compressed to fit view'}
      </div>

      <div className="astro-mobile-toolbar">
        <button type="button" aria-expanded={settingsOpen} aria-controls="scene-settings" onClick={() => setSettingsOpen((v) => !v)}>
          <SlidersHorizontal className="w-4 h-4" /> Settings
          <ChevronDown className={`w-3.5 h-3.5 ${settingsOpen ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" aria-pressed={showWebcamPreview} onClick={onToggleShowWebcam}>
          <Video className="w-4 h-4" /> {showWebcamPreview ? 'Camera on' : 'Webcam'}
        </button>
        <button type="button" onClick={onToggleHudHidden}>
          <EyeOff className="w-4 h-4" /> Hide HUD
        </button>
      </div>

      {/* Main toolbar */}
      <nav
        aria-label="Scene Controls"
        id="scene-settings"
        className={`astro-scene-settings ${settingsOpen ? 'astro-settings-open' : ''} flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/12 bg-[#0b101b]/85 px-2.5 py-2 shadow-2xl`}
      >
        {items.map((item) => (
          <button
            key={item.key}
            data-setting={item.key}
            type="button"
            onClick={item.onClick}
            aria-pressed={item.active}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              item.active
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/45'
                : 'text-slate-300 border border-transparent hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={onToggleHudHidden}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          data-setting="hide-hud"
          title="Hide HUD"
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>Hide HUD</span>
        </button>
      </nav>
    </div>
  );
};
