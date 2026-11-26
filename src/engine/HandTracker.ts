import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { CONFIG } from '../config/astroConfig';
import type { NormalizedLandmark } from './OneEuroFilter';

export type TrackerErrorKind =
  | 'insecure-context'
  | 'permission-denied'
  | 'not-found'
  | 'in-use'
  | 'model-failed'
  | 'unknown';

export interface TrackerError {
  kind: TrackerErrorKind;
  title: string;
  message: string;
  canRetry: boolean;
}

export interface HandDetectionResult {
  landmarks: NormalizedLandmark[][];
  handednesses: Array<{ categoryName?: string; score?: number }>;
  timestampMs: number;
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private rafId: number | null = null;
  private lastVideoTime = -1;
  private isPausedByVisibility = false;
  private isRunning = false;
  private mirrorWebcam = true;

  // Hand-tracking FPS tracking
  private trackingFrames = 0;
  private lastFpsUpdateMs = performance.now();
  public currentTrackingFps = 0;

  private onResultCallback: ((result: HandDetectionResult) => void) | null = null;
  private onProgressCallback: ((progress: number, status: string) => void) | null = null;

  constructor(options?: {
    onResult?: (result: HandDetectionResult) => void;
    onProgress?: (progress: number, status: string) => void;
  }) {
    this.onResultCallback = options?.onResult ?? null;
    this.onProgressCallback = options?.onProgress ?? null;
  }

  setMirrorWebcam(mirror: boolean): void {
    this.mirrorWebcam = mirror;
  }

  attachElements(videoEl: HTMLVideoElement | null, overlayCanvas: HTMLCanvasElement | null): void {
    this.videoEl = videoEl;
    this.overlayCanvas = overlayCanvas;
    if (this.videoEl && this.stream && this.videoEl.srcObject !== this.stream) {
      this.videoEl.srcObject = this.stream;
      void this.videoEl.play().catch(() => {});
    }
  }

  private classifyMediaError(err: unknown): TrackerError {
    if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      return {
        kind: 'insecure-context',
        title: 'HTTPS Required for Camera',
        message:
          'Browser camera access requires HTTPS or localhost. Switch to HTTPS or use Mouse & Keyboard mode.',
        canRetry: false,
      };
    }

    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        kind: 'permission-denied',
        title: 'Camera Permission Denied',
        message:
          'Please allow camera access in your browser address bar, or continue exploring with your mouse and keyboard.',
        canRetry: true,
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        kind: 'not-found',
        title: 'No Camera Found',
        message:
          'We could not detect a connected webcam. Connect a camera to retry, or use Mouse & Keyboard mode.',
        canRetry: true,
      };
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return {
        kind: 'in-use',
        title: 'Camera In Use',
        message:
          'Your webcam appears to be busy in another app (like Zoom or Meet). Close that app and retry.',
        canRetry: true,
      };
    }

    return {
      kind: 'unknown',
      title: 'Camera Unavailable',
      message:
        err instanceof Error
          ? err.message
          : 'Could not start the webcam. You can continue using Mouse & Keyboard mode.',
      canRetry: true,
    };
  }

  async initializeAndStart(
    videoEl: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement | null
  ): Promise<TrackerError | null> {
    this.videoEl = videoEl;
    this.overlayCanvas = overlayCanvas;

    if (
      !window.isSecureContext &&
      location.hostname !== 'localhost' &&
      location.hostname !== '127.0.0.1'
    ) {
      return {
        kind: 'insecure-context',
        title: 'HTTPS Required for Camera',
        message:
          'Webcam access requires HTTPS or localhost. You can still explore the full solar system using Mouse & Keyboard.',
        canRetry: false,
      };
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return {
        kind: 'not-found',
        title: 'Camera API Unsupported',
        message: 'This browser does not support webcam capture. Use Mouse & Keyboard mode to explore.',
        canRetry: false,
      };
    }

    try {
      this.onProgressCallback?.(15, 'Requesting camera permission...');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: 640,
          height: 480,
          facingMode: 'user',
        },
        audio: false,
      });

      this.videoEl.srcObject = this.stream;
      this.videoEl.playsInline = true;
      this.videoEl.muted = true;
      await this.videoEl.play();
    } catch (err) {
      return this.classifyMediaError(err);
    }

    try {
      if (!this.landmarker) {
        this.onProgressCallback?.(45, 'Loading MediaPipe vision runtime...');
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks(CONFIG.mediapipe.wasmUrl);

        this.onProgressCallback?.(75, 'Downloading hand tracking model...');
        try {
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: CONFIG.mediapipe.modelUrl,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: CONFIG.mediapipe.numHands,
            minHandDetectionConfidence: CONFIG.mediapipe.minHandDetectionConfidence,
            minHandPresenceConfidence: CONFIG.mediapipe.minHandPresenceConfidence,
            minTrackingConfidence: CONFIG.mediapipe.minTrackingConfidence,
          });
        } catch {
          // Automatic CPU fallback if GPU delegate fails
          this.onProgressCallback?.(85, 'Switching to CPU vision delegate...');
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: CONFIG.mediapipe.modelUrl,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: CONFIG.mediapipe.numHands,
            minHandDetectionConfidence: CONFIG.mediapipe.minHandDetectionConfidence,
            minHandPresenceConfidence: CONFIG.mediapipe.minHandPresenceConfidence,
            minTrackingConfidence: CONFIG.mediapipe.minTrackingConfidence,
          });
        }
      }

      this.onProgressCallback?.(100, 'Hand tracking ready');
      this.startLoop();
      return null;
    } catch (err) {
      this.stopStreamOnly();
      return {
        kind: 'model-failed',
        title: 'Hand Tracking Model Failed to Load',
        message:
          err instanceof Error
            ? `Could not load MediaPipe HandLandmarker (${err.message}). Check your network and retry.`
            : 'Could not load MediaPipe HandLandmarker. Check your network connection and retry.',
        canRetry: true,
      };
    }
  }

  private handleVisibilityChange = (): void => {
    this.isPausedByVisibility = document.hidden;
  };

  private startLoop(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const step = () => {
      if (!this.isRunning) return;

      if (
        !this.isPausedByVisibility &&
        this.videoEl &&
        this.landmarker &&
        this.videoEl.readyState >= 2 &&
        this.videoEl.currentTime !== this.lastVideoTime
      ) {
        this.lastVideoTime = this.videoEl.currentTime;
        const now = performance.now();

        try {
          const detection = this.landmarker.detectForVideo(this.videoEl, now);
          const landmarks = (detection.landmarks || []) as NormalizedLandmark[][];
          const handednesses = (detection.handednesses || []).map((group) => ({
            categoryName: group[0]?.categoryName,
            score: group[0]?.score,
          }));

          this.drawSkeleton(landmarks);
          this.onResultCallback?.({
            landmarks,
            handednesses,
            timestampMs: now,
          });

          // Tracking FPS update
          this.trackingFrames++;
          if (now - this.lastFpsUpdateMs >= 500) {
            this.currentTrackingFps = Math.round(
              (this.trackingFrames * 1000) / (now - this.lastFpsUpdateMs)
            );
            this.trackingFrames = 0;
            this.lastFpsUpdateMs = now;
          }
        } catch {
          // Skip transient frame errors without crashing loop
        }
      }

      this.rafId = requestAnimationFrame(step);
    };

    this.rafId = requestAnimationFrame(step);
  }

  private drawSkeleton(hands: NormalizedLandmark[][]): void {
    const canvas = this.overlayCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!hands.length) return;

    for (let handIdx = 0; handIdx < hands.length; handIdx++) {
      const lms = hands[handIdx];
      const strokeColor = handIdx === 0 ? 'rgba(245, 158, 11, 0.9)' : 'rgba(56, 189, 248, 0.9)';
      const dotColor = handIdx === 0 ? '#fde68a' : '#bae6fd';

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = lms[a];
        const pb = lms[b];
        if (!pa || !pb) continue;
        const ax = (this.mirrorWebcam ? 1 - pa.x : pa.x) * w;
        const ay = pa.y * h;
        const bx = (this.mirrorWebcam ? 1 - pb.x : pb.x) * w;
        const by = pb.y * h;
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();

      ctx.fillStyle = dotColor;
      for (let i = 0; i < lms.length; i++) {
        const lm = lms[i];
        const x = (this.mirrorWebcam ? 1 - lm.x : lm.x) * w;
        const y = lm.y * h;
        ctx.beginPath();
        ctx.arc(x, y, i === 4 || i === 8 ? 3.4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private stopStreamOnly(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
  }

  dispose(): void {
    this.isRunning = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopStreamOnly();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
