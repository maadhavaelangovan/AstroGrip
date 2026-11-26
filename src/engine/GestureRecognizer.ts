import { CONFIG } from '../config/astroConfig';
import { LandmarkFilterBank, type NormalizedLandmark } from './OneEuroFilter';

export type GestureType =
  | 'NONE'
  | 'OPEN_PALM'
  | 'OPEN_PALM_EXIT'
  | 'PINCH'
  | 'TWO_HAND_SPREAD'
  | 'FIST'
  | 'POINT'
  | 'THUMBS_UP'
  | 'THUMBS_DOWN'
  | 'PEACE';

export interface GestureFrameOutput {
  activeGesture: GestureType;
  gestureLabel: string;
  handCount: number;
  handLost: boolean;
  // Camera control deltas for this frame
  rotateDeltaX: number; // Screen-normalized delta for azimuth
  rotateDeltaY: number; // Screen-normalized delta for elevation
  zoomDelta: number; // Positive = zoom in, negative = zoom out
  panDeltaX: number; // Screen-normalized 2D grab delta
  panDeltaY: number;
  rollDelta: number; // Radians roll from two-hand rotation
  // Pointing reticle (normalized 0..1 screen coords)
  reticleActive: boolean;
  reticleX: number;
  reticleY: number;
  pinchClickTriggered: boolean;
  // Hold actions
  holdProgress: number; // 0..1 progress for timed gestures (thumbs, peace, exit-focus)
  holdActionLabel: string | null;
  triggeredAction:
    | 'TIME_SPEED_UP'
    | 'TIME_SPEED_DOWN'
    | 'RESET_VIEW'
    | 'EXIT_FOCUS'
    | null;
}

interface HandAnalysis {
  landmarks: NormalizedLandmark[];
  handedness: 'Left' | 'Right';
  palmCenter: { x: number; y: number };
  palmSize: number;
  pinchRatio: number;
  isPinching: boolean;
  fingers: {
    thumb: boolean;
    index: boolean;
    middle: boolean;
    ring: boolean;
    pinky: boolean;
  };
  curled: {
    index: boolean;
    middle: boolean;
    ring: boolean;
    pinky: boolean;
  };
  thumbVerticalDir: 'up' | 'down' | 'neutral';
  rawGesture: GestureType;
}

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function dist3D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z - b.z) * 0.5;
  return Math.hypot(dx, dy, dz);
}

export class GestureRecognizer {
  private filterBanks = [
    new LandmarkFilterBank(
      CONFIG.oneEuro.minCutoff,
      CONFIG.oneEuro.beta,
      CONFIG.oneEuro.dCutoff
    ),
    new LandmarkFilterBank(
      CONFIG.oneEuro.minCutoff,
      CONFIG.oneEuro.beta,
      CONFIG.oneEuro.dCutoff
    ),
  ];

  // Hysteresis state machine
  private activeGesture: GestureType = 'NONE';
  private candidateGesture: GestureType = 'NONE';
  private candidateFrames = 0;

  // Per-hand pinch hysteresis
  private pinchStateByHand: [boolean, boolean] = [false, false];

  // Relative anchor / previous frame values
  private lastPalmPos: { x: number; y: number } | null = null;
  private lastPalmSize: number | null = null;
  private lastTwoHandDist: number | null = null;
  private lastTwoHandAngle: number | null = null;
  private openPalmAnchorPos: { x: number; y: number } | null = null;

  // Timed hold state
  private holdStartTimeMs = 0;
  private holdTriggeredForCurrentGesture = false;
  private pointStartTimeMs = 0;
  private wasPointingRecentlyAtMs = 0;
  private lastReticlePos = { x: 0.5, y: 0.5 };

  // Hand lost tracking
  private lastHandSeenMs = 0;
  private handLost = false;

  reset(): void {
    this.filterBanks[0].reset();
    this.filterBanks[1].reset();
    this.activeGesture = 'NONE';
    this.candidateGesture = 'NONE';
    this.candidateFrames = 0;
    this.pinchStateByHand = [false, false];
    this.lastPalmPos = null;
    this.lastPalmSize = null;
    this.lastTwoHandDist = null;
    this.lastTwoHandAngle = null;
    this.openPalmAnchorPos = null;
    this.holdStartTimeMs = 0;
    this.holdTriggeredForCurrentGesture = false;
  }

  private analyzeHand(
    rawLandmarks: NormalizedLandmark[],
    rawHandedness: string,
    handIdx: number,
    nowMs: number,
    mirrorWebcam: boolean
  ): HandAnalysis {
    // Mirror X in selfie view so moving hand right moves cursor/scene right
    const mirrored = rawLandmarks.map((lm) => ({
      x: mirrorWebcam ? 1 - lm.x : lm.x,
      y: lm.y,
      z: lm.z,
    }));

    const landmarks = this.filterBanks[handIdx].filterLandmarks(mirrored, nowMs);

    // MediaPipe handedness flips in mirrored view; correct it so labels stay accurate
    let handedness: 'Left' | 'Right' = rawHandedness === 'Left' ? 'Left' : 'Right';
    if (mirrorWebcam) {
      handedness = handedness === 'Left' ? 'Right' : 'Left';
    }

    const wrist = landmarks[0];
    const thumbMcp = landmarks[2];
    const thumbIp = landmarks[3];
    const thumbTip = landmarks[4];
    const indexMcp = landmarks[5];
    const indexPip = landmarks[6];
    const indexTip = landmarks[8];
    const middleMcp = landmarks[9];
    const middlePip = landmarks[10];
    const middleTip = landmarks[12];
    const ringPip = landmarks[14];
    const ringTip = landmarks[16];
    const pinkyMcp = landmarks[17];
    const pinkyPip = landmarks[18];
    const pinkyTip = landmarks[20];

    const palmSize = Math.max(0.04, dist2D(wrist, middleMcp));
    const palmCenter = {
      x: (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) * 0.25,
      y: (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) * 0.25,
    };

    // Rotation-invariant finger extension & curl detection (distance to wrist)
    const isExtended = (tip: NormalizedLandmark, pip: NormalizedLandmark) =>
      dist3D(tip, wrist) > dist3D(pip, wrist) * CONFIG.gestures.fingerExtendRatio;
    const isCurled = (tip: NormalizedLandmark, pip: NormalizedLandmark) =>
      dist3D(tip, wrist) < dist3D(pip, wrist) * CONFIG.gestures.fingerCurlRatio;

    const indexExt = isExtended(indexTip, indexPip);
    const middleExt = isExtended(middleTip, middlePip);
    const ringExt = isExtended(ringTip, ringPip);
    const pinkyExt = isExtended(pinkyTip, pinkyPip);

    const indexCurled = isCurled(indexTip, indexPip);
    const middleCurled = isCurled(middleTip, middlePip);
    const ringCurled = isCurled(ringTip, ringPip);
    const pinkyCurled = isCurled(pinkyTip, pinkyPip);

    // Special thumb extension check (distance from thumb tip to pinky MCP vs IP to pinky MCP)
    const thumbTipToPinky = dist3D(thumbTip, pinkyMcp);
    const thumbIpToPinky = dist3D(thumbIp, pinkyMcp);
    const thumbTipToWrist = dist3D(thumbTip, wrist);
    const thumbMcpToWrist = dist3D(thumbMcp, wrist);
    const thumbExt =
      thumbTipToPinky > thumbIpToPinky * CONFIG.gestures.thumbExtendRatio &&
      thumbTipToWrist > thumbMcpToWrist * 1.08;

    // Thumb direction for Thumbs Up / Thumbs Down
    const thumbDy = thumbTip.y - thumbMcp.y;
    const thumbDx = thumbTip.x - thumbMcp.x;
    let thumbVerticalDir: 'up' | 'down' | 'neutral' = 'neutral';
    if (thumbExt && Math.abs(thumbDy) > Math.abs(thumbDx) * 1.15) {
      if (thumbDy < -palmSize * 0.45) thumbVerticalDir = 'up';
      else if (thumbDy > palmSize * 0.45) thumbVerticalDir = 'down';
    }

    // Pinch ratio with hysteresis
    const pinchDist = dist2D(thumbTip, indexTip);
    const pinchRatio = pinchDist / palmSize;
    const prevPinch = this.pinchStateByHand[handIdx];
    const isPinching = prevPinch
      ? pinchRatio < CONFIG.gestures.pinchExitRatio
      : pinchRatio < CONFIG.gestures.pinchEnterRatio;
    this.pinchStateByHand[handIdx] = isPinching;

    // Classify single-hand pose
    let rawGesture: GestureType = 'NONE';
    const allFourCurled = indexCurled && middleCurled && ringCurled && pinkyCurled;

    if (
      thumbExt &&
      indexExt &&
      middleExt &&
      ringExt &&
      pinkyExt &&
      !isPinching
    ) {
      rawGesture = 'OPEN_PALM';
    } else if (
      indexExt &&
      middleExt &&
      ringCurled &&
      pinkyCurled &&
      !isPinching
    ) {
      rawGesture = 'PEACE';
    } else if (
      indexExt &&
      middleCurled &&
      ringCurled &&
      pinkyCurled &&
      !isPinching
    ) {
      rawGesture = 'POINT';
    } else if (thumbExt && allFourCurled && thumbVerticalDir === 'up') {
      rawGesture = 'THUMBS_UP';
    } else if (thumbExt && allFourCurled && thumbVerticalDir === 'down') {
      rawGesture = 'THUMBS_DOWN';
    } else if (allFourCurled && !thumbExt) {
      rawGesture = 'FIST';
    } else if (isPinching) {
      rawGesture = 'PINCH';
    } else if (indexExt && middleExt && ringExt && pinkyExt) {
      // Fallback open palm if thumb angle is slightly ambiguous
      rawGesture = 'OPEN_PALM';
    }

    return {
      landmarks,
      handedness,
      palmCenter,
      palmSize,
      pinchRatio,
      isPinching,
      fingers: {
        thumb: thumbExt,
        index: indexExt,
        middle: middleExt,
        ring: ringExt,
        pinky: pinkyExt,
      },
      curled: {
        index: indexCurled,
        middle: middleCurled,
        ring: ringCurled,
        pinky: pinkyCurled,
      },
      thumbVerticalDir,
      rawGesture,
    };
  }

  process(
    handsLandmarks: NormalizedLandmark[][],
    handednesses: Array<{ categoryName?: string; score?: number }>,
    nowMs: number,
    options: { mirrorWebcam: boolean; isFocused: boolean }
  ): GestureFrameOutput {
    const emptyOutput = (handLost: boolean): GestureFrameOutput => ({
      activeGesture: 'NONE',
      gestureLabel: handLost ? 'Show your hand' : 'Ready',
      handCount: 0,
      handLost,
      rotateDeltaX: 0,
      rotateDeltaY: 0,
      zoomDelta: 0,
      panDeltaX: 0,
      panDeltaY: 0,
      rollDelta: 0,
      reticleActive: false,
      reticleX: this.lastReticlePos.x,
      reticleY: this.lastReticlePos.y,
      pinchClickTriggered: false,
      holdProgress: 0,
      holdActionLabel: null,
      triggeredAction: null,
    });

    // Confidence gating: keep only hands with acceptable tracking confidence
    const validHands: Array<{ lms: NormalizedLandmark[]; label: string }> = [];
    for (let i = 0; i < Math.min(2, handsLandmarks.length); i++) {
      const score = handednesses[i]?.score ?? 1.0;
      if (score >= CONFIG.mediapipe.minFrameConfidence && handsLandmarks[i]?.length === 21) {
        validHands.push({
          lms: handsLandmarks[i],
          label: handednesses[i]?.categoryName || 'Right',
        });
      }
    }

    if (validHands.length === 0) {
      if (this.lastHandSeenMs > 0 && nowMs - this.lastHandSeenMs > CONFIG.gestures.handLostTimeoutMs) {
        if (!this.handLost) {
          this.reset();
          this.handLost = true;
        }
        return emptyOutput(true);
      }
      return emptyOutput(this.handLost);
    }

    this.lastHandSeenMs = nowMs;
    this.handLost = false;

    const analyzed = validHands.map((h, idx) =>
      this.analyzeHand(h.lms, h.label, idx, nowMs, options.mirrorWebcam)
    );

    // Determine candidate gesture (two-hand spread/squeeze takes precedence when 2 hands are open/pinching)
    let rawGesture: GestureType = analyzed[0].rawGesture;
    if (analyzed.length === 2) {
      const h0 = analyzed[0];
      const h1 = analyzed[1];
      const h0Ready =
        h0.rawGesture === 'OPEN_PALM' || h0.rawGesture === 'PINCH' || h0.isPinching;
      const h1Ready =
        h1.rawGesture === 'OPEN_PALM' || h1.rawGesture === 'PINCH' || h1.isPinching;
      if (h0Ready && h1Ready) {
        rawGesture = 'TWO_HAND_SPREAD';
      }
    }

    // Hysteresis: require N consecutive frames before switching active gesture
    if (rawGesture !== this.activeGesture) {
      if (rawGesture === this.candidateGesture) {
        this.candidateFrames++;
      } else {
        this.candidateGesture = rawGesture;
        this.candidateFrames = 1;
      }

      if (this.candidateFrames >= CONFIG.gestures.stabilityFrames) {
        const prevGesture = this.activeGesture;
        this.activeGesture = rawGesture;
        this.candidateFrames = 0;

        // Reset anchors on gesture transition so scene never jumps
        this.lastPalmPos = { ...analyzed[0].palmCenter };
        this.lastPalmSize = analyzed[0].palmSize;
        this.openPalmAnchorPos = { ...analyzed[0].palmCenter };
        this.holdStartTimeMs = nowMs;
        this.holdTriggeredForCurrentGesture = false;

        if (analyzed.length === 2) {
          this.lastTwoHandDist = Math.hypot(
            analyzed[1].palmCenter.x - analyzed[0].palmCenter.x,
            analyzed[1].palmCenter.y - analyzed[0].palmCenter.y
          );
          this.lastTwoHandAngle = Math.atan2(
            analyzed[1].palmCenter.y - analyzed[0].palmCenter.y,
            analyzed[1].palmCenter.x - analyzed[0].palmCenter.x
          );
        } else {
          this.lastTwoHandDist = null;
          this.lastTwoHandAngle = null;
        }

        if (rawGesture === 'POINT') {
          this.pointStartTimeMs = nowMs;
        }

        // Check quick pinch-click while pointing!
        let pinchClickFromTransition = false;
        if (
          rawGesture === 'PINCH' &&
          (prevGesture === 'POINT' ||
            nowMs - this.wasPointingRecentlyAtMs <
              CONFIG.gestures.pinchClickMaxSeconds * 1000)
        ) {
          pinchClickFromTransition = true;
        }

        return this.computeGestureEffect(
          analyzed,
          nowMs,
          options.isFocused,
          pinchClickFromTransition
        );
      }
    } else {
      this.candidateFrames = 0;
    }

    return this.computeGestureEffect(analyzed, nowMs, options.isFocused, false);
  }

  private computeGestureEffect(
    analyzed: HandAnalysis[],
    nowMs: number,
    isFocused: boolean,
    pinchClickFromTransition: boolean
  ): GestureFrameOutput {
    const primary = analyzed[0];
    let rotateDeltaX = 0;
    let rotateDeltaY = 0;
    let zoomDelta = 0;
    let panDeltaX = 0;
    let panDeltaY = 0;
    let rollDelta = 0;
    let reticleActive = false;
    let reticleX = this.lastReticlePos.x;
    let reticleY = this.lastReticlePos.y;
    let pinchClickTriggered = pinchClickFromTransition;
    let holdProgress = 0;
    let holdActionLabel: string | null = null;
    let triggeredAction: GestureFrameOutput['triggeredAction'] = null;
    let effectiveGesture = this.activeGesture;
    let gestureLabel = 'Idle';

    switch (this.activeGesture) {
      case 'OPEN_PALM': {
        gestureLabel = 'Open Palm: Rotating';
        if (this.lastPalmPos) {
          rotateDeltaX = primary.palmCenter.x - this.lastPalmPos.x;
          rotateDeltaY = primary.palmCenter.y - this.lastPalmPos.y;
        }
        this.lastPalmPos = { ...primary.palmCenter };

        // Check if palm is held still while focused -> exit focus after 1.5s
        if (isFocused && this.openPalmAnchorPos) {
          const drift = Math.hypot(
            primary.palmCenter.x - this.openPalmAnchorPos.x,
            primary.palmCenter.y - this.openPalmAnchorPos.y
          );
          if (drift > CONFIG.gestures.openPalmStillThreshold) {
            this.openPalmAnchorPos = { ...primary.palmCenter };
            this.holdStartTimeMs = nowMs;
            this.holdTriggeredForCurrentGesture = false;
          } else {
            const elapsedSec = (nowMs - this.holdStartTimeMs) * 0.001;
            holdProgress = Math.min(
              1,
              elapsedSec / CONFIG.gestures.openPalmExitHoldSeconds
            );
            if (elapsedSec > 0.3) {
              effectiveGesture = 'OPEN_PALM_EXIT';
              gestureLabel = 'Hold Palm Still: Back to Overview';
              holdActionLabel = 'Returning to overview';
            }
            if (
              !this.holdTriggeredForCurrentGesture &&
              elapsedSec >= CONFIG.gestures.openPalmExitHoldSeconds
            ) {
              this.holdTriggeredForCurrentGesture = true;
              triggeredAction = 'EXIT_FOCUS';
            }
          }
        }
        break;
      }

      case 'PINCH': {
        gestureLabel = 'Pinch: Zooming';
        // Single-hand zoom via palm size depth change OR vertical hand movement
        let depthDelta = 0;
        let verticalDelta = 0;
        if (this.lastPalmSize !== null && this.lastPalmSize > 0.01) {
          depthDelta = (primary.palmSize - this.lastPalmSize) / this.lastPalmSize;
        }
        if (this.lastPalmPos) {
          // Moving hand up (smaller Y) zooms in; down zooms out
          verticalDelta = -(primary.palmCenter.y - this.lastPalmPos.y);
        }
        // Combine depth + vertical motion cleanly
        zoomDelta =
          depthDelta * CONFIG.camera.zoomMultiplierPerDepth * 0.45 +
          verticalDelta * 2.1;

        this.lastPalmSize = primary.palmSize;
        this.lastPalmPos = { ...primary.palmCenter };
        break;
      }

      case 'TWO_HAND_SPREAD': {
        if (analyzed.length === 2) {
          gestureLabel = 'Two Hands: Zoom & Roll';
          const h0 = analyzed[0];
          const h1 = analyzed[1];
          const dist = Math.hypot(
            h1.palmCenter.x - h0.palmCenter.x,
            h1.palmCenter.y - h0.palmCenter.y
          );
          const angle = Math.atan2(
            h1.palmCenter.y - h0.palmCenter.y,
            h1.palmCenter.x - h0.palmCenter.x
          );

          if (this.lastTwoHandDist !== null) {
            zoomDelta = (dist - this.lastTwoHandDist) * CONFIG.camera.zoomMultiplierPerSpread;
          }
          if (this.lastTwoHandAngle !== null) {
            let dAngle = angle - this.lastTwoHandAngle;
            // Wrap around -PI..PI
            if (dAngle > Math.PI) dAngle -= Math.PI * 2;
            if (dAngle < -Math.PI) dAngle += Math.PI * 2;
            rollDelta = dAngle;
          }
          this.lastTwoHandDist = dist;
          this.lastTwoHandAngle = angle;
        }
        break;
      }

      case 'FIST': {
        gestureLabel = 'Fist: Grab & Drag';
        if (this.lastPalmPos) {
          panDeltaX = primary.palmCenter.x - this.lastPalmPos.x;
          panDeltaY = primary.palmCenter.y - this.lastPalmPos.y;
        }
        this.lastPalmPos = { ...primary.palmCenter };
        break;
      }

      case 'POINT': {
        gestureLabel = 'Point: Select Planet';
        reticleActive = true;
        const indexTip = primary.landmarks[8];
        // Slight padding remapping so comfortable hand positions reach screen edges
        reticleX = Math.min(1, Math.max(0, (indexTip.x - 0.12) / 0.76));
        reticleY = Math.min(1, Math.max(0, (indexTip.y - 0.12) / 0.76));
        this.lastReticlePos = { x: reticleX, y: reticleY };
        this.wasPointingRecentlyAtMs = nowMs;

        // Also detect thumb-to-index-PIP tap while index stays extended for quick pinch-click
        const thumbTip = primary.landmarks[4];
        const indexPip = primary.landmarks[6];
        const tapRatio = dist2D(thumbTip, indexPip) / primary.palmSize;
        if (
          tapRatio < 0.24 &&
          nowMs - this.pointStartTimeMs > 220 &&
          !this.holdTriggeredForCurrentGesture
        ) {
          pinchClickTriggered = true;
          this.holdTriggeredForCurrentGesture = true;
        } else if (tapRatio > 0.34) {
          this.holdTriggeredForCurrentGesture = false;
        }
        break;
      }

      case 'THUMBS_UP': {
        gestureLabel = 'Thumbs Up: Speed Up';
        const elapsedSec = (nowMs - this.holdStartTimeMs) * 0.001;
        holdProgress = Math.min(1, elapsedSec / CONFIG.gestures.thumbsHoldSeconds);
        holdActionLabel = 'Speed +';
        if (
          !this.holdTriggeredForCurrentGesture &&
          elapsedSec >= CONFIG.gestures.thumbsHoldSeconds
        ) {
          this.holdTriggeredForCurrentGesture = true;
          triggeredAction = 'TIME_SPEED_UP';
        }
        break;
      }

      case 'THUMBS_DOWN': {
        gestureLabel = 'Thumbs Down: Slow Down';
        const elapsedSec = (nowMs - this.holdStartTimeMs) * 0.001;
        holdProgress = Math.min(1, elapsedSec / CONFIG.gestures.thumbsHoldSeconds);
        holdActionLabel = 'Speed -';
        if (
          !this.holdTriggeredForCurrentGesture &&
          elapsedSec >= CONFIG.gestures.thumbsHoldSeconds
        ) {
          this.holdTriggeredForCurrentGesture = true;
          triggeredAction = 'TIME_SPEED_DOWN';
        }
        break;
      }

      case 'PEACE': {
        gestureLabel = 'Peace Sign: Reset View';
        const elapsedSec = (nowMs - this.holdStartTimeMs) * 0.001;
        holdProgress = Math.min(1, elapsedSec / CONFIG.gestures.peaceHoldSeconds);
        holdActionLabel = 'Resetting View';
        if (
          !this.holdTriggeredForCurrentGesture &&
          elapsedSec >= CONFIG.gestures.peaceHoldSeconds
        ) {
          this.holdTriggeredForCurrentGesture = true;
          triggeredAction = 'RESET_VIEW';
        }
        break;
      }

      default:
        gestureLabel = 'Hand Detected';
        break;
    }

    return {
      activeGesture: effectiveGesture,
      gestureLabel,
      handCount: analyzed.length,
      handLost: false,
      rotateDeltaX,
      rotateDeltaY,
      zoomDelta,
      panDeltaX,
      panDeltaY,
      rollDelta,
      reticleActive,
      reticleX,
      reticleY,
      pinchClickTriggered,
      holdProgress,
      holdActionLabel,
      triggeredAction,
    };
  }
}
