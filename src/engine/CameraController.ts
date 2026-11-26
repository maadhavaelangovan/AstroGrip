import * as THREE from 'three';
import { CONFIG, type SensitivitySettings } from '../config/astroConfig';

const _targetVec = new THREE.Vector3();
const _offsetVec = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _rollQuat = new THREE.Quaternion();

export class CameraController {
  public camera: THREE.PerspectiveCamera;

  // Target spherical coordinates (what user inputs adjust)
  private targetTheta: number = CONFIG.camera.defaultTheta;
  private targetPhi: number = CONFIG.camera.defaultPhi;
  private targetRadius: number = CONFIG.camera.defaultRadius;
  private targetRoll = 0;
  private targetPan = new THREE.Vector3(0, 0, 0);

  // Current smoothed spherical coordinates
  private currentTheta: number = CONFIG.camera.defaultTheta;
  private currentPhi: number = CONFIG.camera.defaultPhi;
  private currentRadius: number = CONFIG.camera.defaultRadius;
  private currentRoll = 0;
  private currentPan = new THREE.Vector3(0, 0, 0);
  private currentFocusWorld = new THREE.Vector3(0, 0, 0);

  private focusedBodyId: string | null = null;
  private minRadius: number = CONFIG.camera.minRadiusOverview;
  private maxRadius: number = CONFIG.camera.maxRadiusOverview;
  private reduceMotion = false;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.updateCameraTransform(1);
  }

  setReduceMotion(reduce: boolean): void {
    this.reduceMotion = reduce;
  }

  getFocusedBodyId(): string | null {
    return this.focusedBodyId;
  }

  focusOnBody(bodyId: string | null, bodyRadius = 1): void {
    this.focusedBodyId = bodyId;
    this.targetPan.set(0, 0, 0);
    this.targetRoll = 0;

    if (!bodyId) {
      this.minRadius = CONFIG.camera.minRadiusOverview;
      this.maxRadius = CONFIG.camera.maxRadiusOverview;
      this.targetRadius = Math.max(this.targetRadius, 75);
      return;
    }

    const clampedR = Math.max(0.45, bodyRadius);
    this.minRadius = Math.max(1.2, clampedR * 2.0);
    this.maxRadius = Math.max(45, clampedR * 24);
    this.targetRadius = THREE.MathUtils.clamp(
      clampedR * 4.4 + 1.4,
      this.minRadius,
      this.maxRadius
    );
    this.targetPhi = 1.15;
  }

  reset(): void {
    this.focusedBodyId = null;
    this.minRadius = CONFIG.camera.minRadiusOverview;
    this.maxRadius = CONFIG.camera.maxRadiusOverview;
    this.targetTheta = CONFIG.camera.defaultTheta;
    this.targetPhi = CONFIG.camera.defaultPhi;
    this.targetRadius = CONFIG.camera.defaultRadius;
    this.targetRoll = 0;
    this.targetPan.set(0, 0, 0);
  }

  applyRotate(deltaNormX: number, deltaNormY: number, sensitivity: SensitivitySettings): void {
    const scale = CONFIG.camera.rotateRadiansPerScreen * sensitivity.rotate;
    this.targetTheta -= deltaNormX * scale;
    this.targetPhi = THREE.MathUtils.clamp(
      this.targetPhi - deltaNormY * scale * 0.8,
      CONFIG.camera.minPhi,
      CONFIG.camera.maxPhi
    );
  }

  applyZoom(zoomDelta: number, sensitivity: SensitivitySettings): void {
    const factor = Math.exp(-zoomDelta * sensitivity.zoom);
    this.targetRadius = THREE.MathUtils.clamp(
      this.targetRadius * factor,
      this.minRadius,
      this.maxRadius
    );
  }

  applyPan(deltaNormX: number, deltaNormY: number, sensitivity: SensitivitySettings): void {
    // Compute screen-aligned right and up axes in world space
    this.camera.getWorldDirection(_forward);
    _right.crossVectors(_forward, this.camera.up).normalize();
    _up.crossVectors(_right, _forward).normalize();

    const panScale =
      this.currentRadius * CONFIG.camera.panUnitsPerScreen * sensitivity.pan;
    this.targetPan.addScaledVector(_right, -deltaNormX * panScale);
    this.targetPan.addScaledVector(_up, deltaNormY * panScale);

    // Clamp pan distance so user never loses the solar system completely
    if (this.targetPan.length() > 160) {
      this.targetPan.setLength(160);
    }
  }

  applyRoll(deltaRad: number, sensitivity: SensitivitySettings): void {
    this.targetRoll += deltaRad * sensitivity.rotate * 0.75;
  }

  update(dt: number, focusBodyWorldPos: THREE.Vector3 | null): void {
    const lambda = this.reduceMotion
      ? 24
      : this.focusedBodyId
        ? CONFIG.camera.focusDampingLambda
        : CONFIG.camera.dampingLambda;

    this.currentTheta = THREE.MathUtils.damp(
      this.currentTheta,
      this.targetTheta,
      lambda,
      dt
    );
    this.currentPhi = THREE.MathUtils.damp(
      this.currentPhi,
      this.targetPhi,
      lambda,
      dt
    );
    this.currentRadius = THREE.MathUtils.damp(
      this.currentRadius,
      this.targetRadius,
      lambda,
      dt
    );
    this.currentRoll = THREE.MathUtils.damp(
      this.currentRoll,
      this.targetRoll,
      lambda,
      dt
    );

    const alpha = 1 - Math.exp(-lambda * dt);
    this.currentPan.lerp(this.targetPan, alpha);

    if (focusBodyWorldPos) {
      this.currentFocusWorld.lerp(focusBodyWorldPos, Math.min(1, alpha * 1.4));
    } else {
      _targetVec.set(0, 0, 0);
      this.currentFocusWorld.lerp(_targetVec, alpha);
    }

    this.updateCameraTransform(dt);
  }

  private updateCameraTransform(_dt: number): void {
    const sinPhi = Math.sin(this.currentPhi);
    _offsetVec.set(
      this.currentRadius * sinPhi * Math.sin(this.currentTheta),
      this.currentRadius * Math.cos(this.currentPhi),
      this.currentRadius * sinPhi * Math.cos(this.currentTheta)
    );

    _targetVec.copy(this.currentFocusWorld).add(this.currentPan);
    this.camera.position.copy(_targetVec).add(_offsetVec);

    // Reset up vector before lookAt, then apply roll around view forward vector
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(_targetVec);

    if (Math.abs(this.currentRoll) > 0.0005) {
      this.camera.getWorldDirection(_forward);
      _rollQuat.setFromAxisAngle(_forward, this.currentRoll);
      this.camera.quaternion.premultiply(_rollQuat);
    }
  }

  getTelemetry(): {
    magnificationPct: number;
    azimuthDeg: number;
    elevationDeg: number;
    distanceToTarget: number;
  } {
    const mag = Math.round((CONFIG.camera.defaultRadius / Math.max(1, this.currentRadius)) * 100);
    const az = ((THREE.MathUtils.radToDeg(this.currentTheta) % 360) + 360) % 360;
    const el = 90 - THREE.MathUtils.radToDeg(this.currentPhi);
    return {
      magnificationPct: Math.max(10, Math.min(9999, mag)),
      azimuthDeg: Math.round(az),
      elevationDeg: Math.round(el),
      distanceToTarget: this.currentRadius,
    };
  }
}
