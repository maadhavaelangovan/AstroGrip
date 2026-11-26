export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

class LowPassFilter {
  private initialized = false;
  private y = 0;
  private s = 0;

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.initialized = true;
      this.y = value;
      this.s = value;
      return value;
    }
    this.s = alpha * value + (1 - alpha) * this.s;
    this.y = value;
    return this.s;
  }

  lastRaw(): number {
    return this.y;
  }

  hasLast(): boolean {
    return this.initialized;
  }

  reset(): void {
    this.initialized = false;
    this.y = 0;
    this.s = 0;
  }
}

/**
 * Adaptive 1€ Filter for jitter-free, low-latency hand landmark smoothing.
 */
export class OneEuroFilter {
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  private xFilter = new LowPassFilter();
  private dxFilter = new LowPassFilter();
  private lastTimeSec: number | null = null;

  constructor(minCutoff = 1.4, beta = 0.08, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private alpha(cutoff: number, dt: number): number {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  filter(value: number, timestampSec: number): number {
    if (this.lastTimeSec === null) {
      this.lastTimeSec = timestampSec;
      this.dxFilter.filter(0, 1.0);
      return this.xFilter.filter(value, 1.0);
    }

    const dt = Math.max(1e-4, timestampSec - this.lastTimeSec);
    this.lastTimeSec = timestampSec;

    const prevX = this.xFilter.hasLast() ? this.xFilter.lastRaw() : value;
    const dx = (value - prevX) / dt;
    const edx = this.dxFilter.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);

    return this.xFilter.filter(value, this.alpha(cutoff, dt));
  }

  reset(): void {
    this.lastTimeSec = null;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}

export class LandmarkFilterBank {
  private filters: Array<[OneEuroFilter, OneEuroFilter, OneEuroFilter]> = [];
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;

  constructor(minCutoff = 1.4, beta = 0.08, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    for (let i = 0; i < 21; i++) {
      this.filters.push([
        new OneEuroFilter(this.minCutoff, this.beta, this.dCutoff),
        new OneEuroFilter(this.minCutoff, this.beta, this.dCutoff),
        new OneEuroFilter(this.minCutoff, this.beta, this.dCutoff),
      ]);
    }
  }

  filterLandmarks(
    landmarks: NormalizedLandmark[],
    timestampMs: number
  ): NormalizedLandmark[] {
    const tSec = timestampMs * 0.001;
    const out: NormalizedLandmark[] = new Array(landmarks.length);
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      const f = this.filters[i];
      if (!f) {
        out[i] = { x: lm.x, y: lm.y, z: lm.z };
      } else {
        out[i] = {
          x: f[0].filter(lm.x, tSec),
          y: f[1].filter(lm.y, tSec),
          z: f[2].filter(lm.z, tSec),
        };
      }
    }
    return out;
  }

  reset(): void {
    for (const triple of this.filters) {
      triple[0].reset();
      triple[1].reset();
      triple[2].reset();
    }
  }
}
