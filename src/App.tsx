import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  CONFIG,
  PLANETS,
  PLANET_BY_ID,
  TIME_SPEED_STEPS,
  type SensitivitySettings,
} from './config/astroConfig';
import { SceneManager, type SceneToggles } from './engine/SceneManager';
import { HandTracker, type TrackerError } from './engine/HandTracker';
import { GestureRecognizer } from './engine/GestureRecognizer';
import { InputFallback } from './engine/InputFallback';
import { AIGuide } from './engine/AIGuide';
import { OnboardingOverlay } from './components/OnboardingOverlay';
import { ControlsPanel } from './components/ControlsPanel';
import { InfoPanel } from './components/InfoPanel';
import { BottomToolbar } from './components/BottomToolbar';
import { WebcamPreview } from './components/WebcamPreview';
import { HandReticle } from './components/HandReticle';
import { DebugOverlay } from './components/DebugOverlay';

export default function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const skeletonCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const sceneManagerRef = useRef<SceneManager | null>(null);
  const handTrackerRef = useRef<HandTracker | null>(null);
  const gestureRecognizerRef = useRef<GestureRecognizer | null>(null);
  const inputFallbackRef = useRef<InputFallback | null>(null);
  const aiGuideRef = useRef<AIGuide>(new AIGuide());

  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  // App UI states
  const [webglSupported, setWebglSupported] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [isLoadingTracker, setIsLoadingTracker] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadStatus, setLoadStatus] = useState('');
  const [trackerError, setTrackerError] = useState<TrackerError | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(false);

  const [toggles, setToggles] = useState<SceneToggles>({
    showOrbits: true,
    showLabels: true,
    showMoons: true,
    showAsteroidBelt: true,
    showPluto: false,
    scaleMode: 'explorer',
    enableBloom: true,
    reduceMotion: prefersReducedMotion,
  });

  const [mirrorWebcam, setMirrorWebcam] = useState(true);
  const [showWebcamPreview, setShowWebcamPreview] = useState(false);
  const cameraStartingRef = useRef(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [showDebug, setShowDebug] = useState(false);

  const [timeSpeedIndex, setTimeSpeedIndex] = useState(1); // Default 1x
  const [sensitivity, setSensitivity] = useState<SensitivitySettings>(
    CONFIG.defaultSensitivity
  );
  const [selectedBodyId, setSelectedBodyId] = useState<string | null>(null);

  // Live telemetry & gesture feedback
  const [telemetry, setTelemetry] = useState({
    renderFps: 60,
    trackingFps: 0,
    magnificationPct: 100,
    azimuthDeg: 32,
    elevationDeg: 28,
  });

  const [gestureHud, setGestureHud] = useState({
    label: 'Ready',
    handLost: false,
    reticleActive: false,
    reticleX: 0.5,
    reticleY: 0.5,
    dwellProgress: 0,
    hoveredName: null as string | null,
    holdProgress: 0,
    holdActionLabel: null as string | null,
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Mutable refs for real-time loops without re-creating instances
  const mirrorWebcamRef = useRef(mirrorWebcam);
  mirrorWebcamRef.current = mirrorWebcam;

  const selectedBodyIdRef = useRef(selectedBodyId);
  selectedBodyIdRef.current = selectedBodyId;

  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;

  const timeSpeedIndexRef = useRef(timeSpeedIndex);
  timeSpeedIndexRef.current = timeSpeedIndex;

  const dwellStateRef = useRef<{
    bodyId: string | null;
    startMs: number;
    triggered: boolean;
  }>({ bodyId: null, startMs: 0, triggered: false });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  const handleSelectBody = useCallback(
    (bodyId: string | null) => {
      setSelectedBodyId(bodyId);
      sceneManagerRef.current?.selectBody(bodyId);
      if (bodyId) {
        const body = PLANET_BY_ID.get(bodyId);
        if (body) {
          if (bodyId === 'pluto') {
            setToggles((prev) => (prev.showPluto ? prev : { ...prev, showPluto: true }));
          }
          if (bodyId === 'moon') {
            setToggles((prev) => (prev.showMoons ? prev : { ...prev, showMoons: true }));
          }
          showToast(`Focused: ${body.name}`);
        }
      } else {
        showToast('Solar System Overview');
      }
    },
    [showToast]
  );

  const handleResetView = useCallback(() => {
    setSelectedBodyId(null);
    sceneManagerRef.current?.selectBody(null);
    sceneManagerRef.current?.cameraController.reset();
    showToast('View reset');
  }, [showToast]);

  const handleSelectTimeSpeed = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(TIME_SPEED_STEPS.length - 1, idx));
      setTimeSpeedIndex(clamped);
      const step = TIME_SPEED_STEPS[clamped];
      sceneManagerRef.current?.setTimeSpeed(step.multiplier);
      showToast(`Time speed: ${step.label}`);
    },
    [showToast]
  );

  const handleStepTimeSpeed = useCallback(
    (delta: 1 | -1) => {
      handleSelectTimeSpeed(timeSpeedIndexRef.current + delta);
    },
    [handleSelectTimeSpeed]
  );

  const handleTogglePlayPause = useCallback(() => {
    if (timeSpeedIndexRef.current === 0) {
      handleSelectTimeSpeed(1);
    } else {
      handleSelectTimeSpeed(0);
    }
  }, [handleSelectTimeSpeed]);

  const handleToggleSceneOption = useCallback(
    (key: keyof SceneToggles) => {
      setToggles((prev) => {
        const next: SceneToggles =
          key === 'scaleMode'
            ? {
                ...prev,
                scaleMode: prev.scaleMode === 'explorer' ? 'true-size' : 'explorer',
              }
            : {
                ...prev,
                [key]: !prev[key],
              };
        sceneManagerRef.current?.applyToggles(next);
        if (key === 'scaleMode') {
          showToast(
            next.scaleMode === 'explorer'
              ? 'Scale: Explorer mode'
              : 'Scale: True-size mode'
          );
        }
        return next;
      });
    },
    [showToast]
  );

  // Initialize Three.js SceneManager & InputFallback once
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    if (!SceneManager.isWebGLSupported()) {
      setWebglSupported(false);
      return;
    }

    const manager = new SceneManager(container, {
      initialToggles: toggles,
      onTelemetry: (t) => {
        setTelemetry((prev) => ({
          ...prev,
          renderFps: t.renderFps,
          trackingFps: handTrackerRef.current?.currentTrackingFps ?? 0,
          magnificationPct: t.magnificationPct,
          azimuthDeg: t.azimuthDeg,
          elevationDeg: t.elevationDeg,
        }));
      },
      onQualityFallback: () => {
        setToggles((prev) => ({ ...prev, enableBloom: false }));
        showToast('Low FPS detected: Bloom disabled and density lowered');
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });

    sceneManagerRef.current = manager;
    manager.setTimeSpeed(TIME_SPEED_STEPS[timeSpeedIndexRef.current].multiplier);

    const fallback = new InputFallback(
      manager.renderer.domElement,
      manager,
      sensitivityRef.current,
      {
        onSelectBody: (id) => handleSelectBody(id),
        onResetView: () => handleResetView(),
        onTogglePlayPause: () => handleTogglePlayPause(),
        onStepTimeSpeed: (d) => handleStepTimeSpeed(d),
        onToggleOrbits: () => handleToggleSceneOption('showOrbits'),
        onToggleLabels: () => handleToggleSceneOption('showLabels'),
        onToggleDebug: () => setShowDebug((v) => !v),
        onFocusPlanetIndex: (index) => {
          const target = PLANETS.find((p) => p.orderNumber === index);
          if (target) handleSelectBody(target.id);
        },
      }
    );
    inputFallbackRef.current = fallback;

    return () => {
      fallback.dispose();
      manager.dispose();
      handTrackerRef.current?.dispose();
      handTrackerRef.current = null;
      cameraStartingRef.current = false;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync sensitivity with InputFallback
  useEffect(() => {
    inputFallbackRef.current?.setSensitivity(sensitivity);
  }, [sensitivity]);

  // Sync mirrorWebcam with HandTracker
  useEffect(() => {
    handTrackerRef.current?.setMirrorWebcam(mirrorWebcam);
  }, [mirrorWebcam]);

  const startCameraAndTracking = useCallback(async () => {
    const videoEl = videoRef.current;
    const canvasEl = skeletonCanvasRef.current;
    if (!videoEl || cameraStartingRef.current || handTrackerRef.current) return;

    cameraStartingRef.current = true;

    setTrackerError(null);
    setIsLoadingTracker(true);
    setLoadProgress(5);
    setLoadStatus('Starting webcam...');

    if (!gestureRecognizerRef.current) {
      gestureRecognizerRef.current = new GestureRecognizer();
    } else {
      gestureRecognizerRef.current.reset();
    }

    if (!handTrackerRef.current) {
      handTrackerRef.current = new HandTracker({
        onProgress: (progress, status) => {
          setLoadProgress(progress);
          setLoadStatus(status);
        },
        onResult: (detection) => {
          const recognizer = gestureRecognizerRef.current;
          const scene = sceneManagerRef.current;
          if (!recognizer || !scene) return;

          const out = recognizer.process(
            detection.landmarks,
            detection.handednesses,
            detection.timestampMs,
            {
              mirrorWebcam: mirrorWebcamRef.current,
              isFocused: selectedBodyIdRef.current !== null,
            }
          );

          const sens = sensitivityRef.current;
          if (out.rotateDeltaX !== 0 || out.rotateDeltaY !== 0) {
            scene.cameraController.applyRotate(out.rotateDeltaX, out.rotateDeltaY, sens);
          }
          if (out.zoomDelta !== 0) {
            scene.cameraController.applyZoom(out.zoomDelta, sens);
          }
          if (out.panDeltaX !== 0 || out.panDeltaY !== 0) {
            scene.cameraController.applyPan(out.panDeltaX, out.panDeltaY, sens);
          }
          if (out.rollDelta !== 0) {
            scene.cameraController.applyRoll(out.rollDelta, sens);
          }

          if (out.triggeredAction === 'TIME_SPEED_UP') {
            handleStepTimeSpeed(1);
          } else if (out.triggeredAction === 'TIME_SPEED_DOWN') {
            handleStepTimeSpeed(-1);
          } else if (out.triggeredAction === 'RESET_VIEW') {
            handleResetView();
          } else if (out.triggeredAction === 'EXIT_FOCUS') {
            handleSelectBody(null);
          }

          // Pointing reticle raycast + 0.8s dwell + quick pinch-click
          let dwellProgress = 0;
          let hoveredName: string | null = null;
          if (out.reticleActive) {
            const hit = scene.raycastNormalizedScreen(out.reticleX, out.reticleY);
            scene.setHoveredBody(hit ? hit.id : null);

            if (hit) {
              hoveredName = hit.name;
              if (out.pinchClickTriggered) {
                handleSelectBody(hit.id);
                dwellStateRef.current = {
                  bodyId: hit.id,
                  startMs: detection.timestampMs,
                  triggered: true,
                };
              } else if (dwellStateRef.current.bodyId === hit.id) {
                if (!dwellStateRef.current.triggered) {
                  const elapsed = (detection.timestampMs - dwellStateRef.current.startMs) * 0.001;
                  dwellProgress = Math.min(1, elapsed / CONFIG.gestures.dwellSelectSeconds);
                  if (elapsed >= CONFIG.gestures.dwellSelectSeconds) {
                    dwellStateRef.current.triggered = true;
                    handleSelectBody(hit.id);
                  }
                } else {
                  dwellProgress = 1;
                }
              } else {
                dwellStateRef.current = {
                  bodyId: hit.id,
                  startMs: detection.timestampMs,
                  triggered: false,
                };
              }
            } else {
              dwellStateRef.current = { bodyId: null, startMs: 0, triggered: false };
            }
          } else {
            dwellStateRef.current = { bodyId: null, startMs: 0, triggered: false };
            scene.setHoveredBody(null);
          }

          setGestureHud({
            label: out.gestureLabel,
            handLost: out.handLost,
            reticleActive: out.reticleActive,
            reticleX: out.reticleX,
            reticleY: out.reticleY,
            dwellProgress,
            hoveredName,
            holdProgress: out.holdProgress,
            holdActionLabel: out.holdActionLabel,
          });
        },
      });
    }

    handTrackerRef.current.setMirrorWebcam(mirrorWebcamRef.current);
    const tracker = handTrackerRef.current;
    let err: TrackerError | null;

    try {
      err = await tracker.initializeAndStart(videoEl, canvasEl);
    } catch {
      err = {
        kind: 'unknown',
        title: 'Camera Unavailable',
        message: 'Could not start hand tracking. Please retry.',
        canRetry: true,
      };
    }

    // Initialization may finish after the component has been cleaned up.
    if (handTrackerRef.current !== tracker) {
      tracker.dispose();
      return;
    }

    cameraStartingRef.current = false;
    setIsLoadingTracker(false);

    if (err) {
      tracker.dispose();
      handTrackerRef.current = null;
      setTrackerError(err);
      setCameraEnabled(false);
      setShowWebcamPreview(false);
      showToast(err.title);
    } else {
      setCameraEnabled(true);
      setShowWebcamPreview(true);
      setShowOnboarding(false);
      showToast('Hand tracking active');
    }
  }, [handleResetView, handleSelectBody, handleStepTimeSpeed, showToast]);

  const handleToggleWebcam = useCallback(() => {
    if (cameraStartingRef.current) return;

    if (cameraEnabled) {
      // Release the physical camera instead of only hiding its preview.
      handTrackerRef.current?.dispose();
      handTrackerRef.current = null;
      gestureRecognizerRef.current?.reset();
      dwellStateRef.current = { bodyId: null, startMs: 0, triggered: false };
      sceneManagerRef.current?.setHoveredBody(null);

      const canvas = skeletonCanvasRef.current;
      if (canvas) {
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      }

      setCameraEnabled(false);
      setShowWebcamPreview(false);
      setGestureHud({
        label: 'Camera disabled',
        handLost: false,
        reticleActive: false,
        reticleX: 0.5,
        reticleY: 0.5,
        dwellProgress: 0,
        hoveredName: null,
        holdProgress: 0,
        holdActionLabel: null,
      });
      showToast('Webcam disabled');
    } else {
      void startCameraAndTracking();
    }
  }, [cameraEnabled, startCameraAndTracking, showToast]);

  const selectedBody = useMemo(
    () => (selectedBodyId ? PLANET_BY_ID.get(selectedBodyId) ?? null : null),
    [selectedBodyId]
  );

  if (!webglSupported) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#05070C] p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/35 bg-[#0b101b] p-6 text-center shadow-2xl">
          <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-white">WebGL Not Supported</h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            AstroGrip requires WebGL to render the 3D solar system. Enable hardware acceleration in
            your browser settings or try a modern Chrome, Firefox, Edge, or Safari browser.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#05070C]">
      {/* Isolated Full-Screen 3D Viewport */}
      <div ref={viewportRef} className="absolute inset-0 h-full w-full" />

      {/* Top-Center Title Bar + Toast */}
      {!hudHidden && (
        <header className="fixed top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none">
          <div className="rounded-2xl border border-white/12 bg-[#0b101b]/82 px-5 py-2 shadow-xl">
            <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap">
              AstroGrip: <span className="text-amber-400">Solar System Explorer</span>
            </h1>
          </div>

          {toastMessage && (
            <div className="rounded-xl border border-amber-500/35 bg-[#12100a]/92 px-3.5 py-1.5 text-xs font-medium text-amber-200 shadow-lg whitespace-nowrap">
              {toastMessage}
            </div>
          )}
        </header>
      )}

      {/* WebGL Context Lost Notice */}
      {contextLost && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 rounded-xl border border-rose-500/40 bg-rose-950/85 px-4 py-2 text-xs text-rose-100">
          3D graphics context paused. Restoring automatically...
        </div>
      )}

      {/* Left Collapsible Controls Panel */}
      {!showOnboarding && !hudHidden && (
        <ControlsPanel
          magnificationPct={telemetry.magnificationPct}
          azimuthDeg={telemetry.azimuthDeg}
          elevationDeg={telemetry.elevationDeg}
          timeSpeedIndex={timeSpeedIndex}
          activeGestureLabel={gestureHud.label}
          handLost={gestureHud.handLost}
          cameraEnabled={cameraEnabled}
          sensitivity={sensitivity}
          onSelectTimeSpeed={handleSelectTimeSpeed}
          onChangeSensitivity={setSensitivity}
          onEnableCamera={() => void startCameraAndTracking()}
        />
      )}

      {/* Right Planet Info Panel */}
      {!showOnboarding && !hudHidden && selectedBody && (
        <InfoPanel
          body={selectedBody}
          scaleMode={toggles.scaleMode}
          aiGuide={aiGuideRef.current}
          onBackToOverview={() => handleSelectBody(null)}
        />
      )}

      {/* Bottom-Center Toolbar */}
      {!showOnboarding && (
        <BottomToolbar
          toggles={toggles}
          mirrorWebcam={mirrorWebcam}
          showWebcamPreview={showWebcamPreview}
          hudHidden={hudHidden}
          onToggle={handleToggleSceneOption}
          onToggleMirrorWebcam={() => setMirrorWebcam((v) => !v)}
          onToggleShowWebcam={handleToggleWebcam}
          onToggleHudHidden={() => setHudHidden((v) => !v)}
        />
      )}

      {/* Bottom-Right Webcam Preview & Skeleton Overlay (always mounted so video stream stays alive) */}
      <WebcamPreview
        videoRef={videoRef}
        canvasRef={skeletonCanvasRef}
        visible={!showOnboarding && !hudHidden && showWebcamPreview && (cameraEnabled || !showOnboarding)}
        cameraEnabled={cameraEnabled}
        mirrorWebcam={mirrorWebcam}
        handLost={gestureHud.handLost}
        activeGestureLabel={gestureHud.label}
        onEnableCamera={() => void startCameraAndTracking()}
      />

      {/* Pointing Hand Reticle & Hold Progress */}
      {!showOnboarding && cameraEnabled && (
        <HandReticle
          active={gestureHud.reticleActive}
          x={gestureHud.reticleX}
          y={gestureHud.reticleY}
          dwellProgress={gestureHud.dwellProgress}
          hoveredName={gestureHud.hoveredName}
          holdProgress={gestureHud.holdProgress}
          holdActionLabel={gestureHud.holdActionLabel}
        />
      )}

      {/* Debug FPS Overlay (toggle with 'D') */}
      <DebugOverlay
        visible={showDebug}
        renderFps={telemetry.renderFps}
        trackingFps={telemetry.trackingFps}
        cameraEnabled={cameraEnabled}
      />

      {/* First-Load Onboarding Overlay */}
      {showOnboarding && (
        <OnboardingOverlay
          isLoading={isLoadingTracker}
          loadProgress={loadProgress}
          loadStatus={loadStatus}
          error={trackerError}
          onStartCamera={() => void startCameraAndTracking()}
          onSkipCamera={() => {
            setShowOnboarding(false);
            setShowWebcamPreview(false);
            showToast('Mouse & Keyboard mode active');
          }}
          onRetry={() => void startCameraAndTracking()}
        />
      )}
    </div>
  );
}