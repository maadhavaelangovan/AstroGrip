import type { SensitivitySettings } from '../config/astroConfig';
import type { SceneManager } from './SceneManager';

export interface InputFallbackCallbacks {
  onSelectBody: (bodyId: string | null) => void;
  onResetView: () => void;
  onTogglePlayPause: () => void;
  onStepTimeSpeed: (delta: 1 | -1) => void;
  onToggleOrbits: () => void;
  onToggleLabels: () => void;
  onToggleDebug: () => void;
  onFocusPlanetIndex: (index: number) => void;
}

export class InputFallback {
  private domElement: HTMLElement;
  private sceneManager: SceneManager;
  private callbacks: InputFallbackCallbacks;
  private sensitivity: SensitivitySettings;

  private isDragging = false;
  private isPanning = false;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private movedDistance = 0;

  constructor(
    domElement: HTMLElement,
    sceneManager: SceneManager,
    sensitivity: SensitivitySettings,
    callbacks: InputFallbackCallbacks
  ) {
    this.domElement = domElement;
    this.sceneManager = sceneManager;
    this.sensitivity = sensitivity;
    this.callbacks = callbacks;

    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
  }

  setSensitivity(s: SensitivitySettings): void {
    this.sensitivity = s;
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.target !== this.domElement) return;
    this.isDragging = true;
    this.isPanning = e.button === 2 || e.shiftKey;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.movedDistance = 0;
  };

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.domElement.getBoundingClientRect();
    if (!this.isDragging) {
      if (e.target === this.domElement && rect.width > 0 && rect.height > 0) {
        const nx = (e.clientX - rect.left) / rect.width;
        const ny = (e.clientY - rect.top) / rect.height;
        const hit = this.sceneManager.raycastNormalizedScreen(nx, ny);
        this.sceneManager.setHoveredBody(hit ? hit.id : null);
        this.domElement.style.cursor = hit ? 'pointer' : 'grab';
      }
      return;
    }

    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.movedDistance += Math.hypot(dx, dy);
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    const normDx = dx / Math.max(1, rect.width);
    const normDy = dy / Math.max(1, rect.height);

    if (this.isPanning) {
      this.sceneManager.cameraController.applyPan(normDx, normDy, this.sensitivity);
    } else {
      this.sceneManager.cameraController.applyRotate(normDx, normDy, this.sensitivity);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;

    // Click select if pointer barely moved
    if (this.movedDistance < 6 && e.button === 0) {
      const rect = this.domElement.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const hit = this.sceneManager.raycastNormalizedScreen(nx, ny);
      if (hit) {
        this.callbacks.onSelectBody(hit.id);
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const zoomAmount = -Math.sign(e.deltaY) * Math.min(0.28, Math.abs(e.deltaY) * 0.0012);
    this.sceneManager.cameraController.applyZoom(zoomAmount, this.sensitivity);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.getAttribute('contenteditable') === 'true')
    ) {
      return;
    }

    switch (e.key) {
      case ' ':
        e.preventDefault();
        this.callbacks.onTogglePlayPause();
        break;
      case 'r':
      case 'R':
        this.callbacks.onResetView();
        break;
      case 'o':
      case 'O':
        this.callbacks.onToggleOrbits();
        break;
      case 'l':
      case 'L':
        this.callbacks.onToggleLabels();
        break;
      case 'd':
      case 'D':
        this.callbacks.onToggleDebug();
        break;
      case 'Escape':
        this.callbacks.onSelectBody(null);
        break;
      case '+':
      case '=':
        this.callbacks.onStepTimeSpeed(1);
        break;
      case '-':
      case '_':
        this.callbacks.onStepTimeSpeed(-1);
        break;
      case '0':
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
      case '6':
      case '7':
      case '8':
        this.callbacks.onFocusPlanetIndex(Number(e.key));
        break;
    }
  };

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
