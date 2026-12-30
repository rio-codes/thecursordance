export interface CursorSample {
  x: number;
  y: number;
  serverTime: number;
  seq: number;
  pressing: boolean;
}

export interface InterpolatedCursor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  pressing: boolean;
  hasSample: boolean;
}

export class CursorInterpolator {
  private buffer: CursorSample[] = [];
  private lastSeq = -1;
  private smoothedVx = 0;
  private smoothedVy = 0;
  private lastEvalTime: number | null = null;
  private lastX = 0.5;
  private lastY = 0.5;
  private readonly maxBuffer = 24;
  private readonly maxExtrapolationMs = 100;

  push(sample: CursorSample): void {
    if (sample.seq >= 0 && sample.seq <= this.lastSeq) {
      return;
    }
    if (sample.seq >= 0) {
      this.lastSeq = sample.seq;
    }

    this.buffer.push(sample);
    if (this.buffer.length > this.maxBuffer) {
      this.buffer.shift();
    }
  }

  reset(): void {
    this.buffer = [];
    this.lastSeq = -1;
    this.smoothedVx = 0;
    this.smoothedVy = 0;
    this.lastEvalTime = null;
  }

  evaluate(serverNow: number, delayMs = 55): InterpolatedCursor {
    if (this.buffer.length === 0) {
      return {
        x: this.lastX,
        y: this.lastY,
        vx: 0,
        vy: 0,
        pressing: false,
        hasSample: false,
      };
    }

    const renderTime = serverNow - Math.max(25, Math.min(140, delayMs));
    let x = this.buffer[this.buffer.length - 1].x;
    let y = this.buffer[this.buffer.length - 1].y;
    let pressing = this.buffer[this.buffer.length - 1].pressing;

    if (this.buffer.length === 1 || renderTime <= this.buffer[0].serverTime) {
      x = this.buffer[0].x;
      y = this.buffer[0].y;
      pressing = this.buffer[0].pressing;
    } else if (renderTime >= this.buffer[this.buffer.length - 1].serverTime) {
      const latest = this.buffer[this.buffer.length - 1];
      const prev = this.buffer[this.buffer.length - 2];
      const dtSamples = latest.serverTime - prev.serverTime;
      const extrapMs = Math.min(
        this.maxExtrapolationMs,
        Math.max(0, renderTime - latest.serverTime),
      );
      if (dtSamples > 0 && dtSamples < 250 && extrapMs > 0) {
        const vx = (latest.x - prev.x) / dtSamples;
        const vy = (latest.y - prev.y) / dtSamples;
        x = Math.max(0, Math.min(1, latest.x + vx * extrapMs));
        y = Math.max(0, Math.min(1, latest.y + vy * extrapMs));
      } else {
        x = latest.x;
        y = latest.y;
      }
      pressing = latest.pressing;
    } else {
      for (let i = 0; i < this.buffer.length - 1; i++) {
        const a = this.buffer[i];
        const b = this.buffer[i + 1];
        if (renderTime >= a.serverTime && renderTime <= b.serverTime) {
          const span = b.serverTime - a.serverTime;
          const t = span > 0 ? (renderTime - a.serverTime) / span : 1;
          x = a.x + (b.x - a.x) * t;
          y = a.y + (b.y - a.y) * t;
          pressing = t < 0.5 ? a.pressing : b.pressing;
          break;
        }
      }
    }

    // Prune stale samples safely behind renderTime
    while (this.buffer.length > 2 && this.buffer[1].serverTime < renderTime - 250) {
      this.buffer.shift();
    }

    if (this.lastEvalTime !== null) {
      const dtSec = (serverNow - this.lastEvalTime) / 1000;
      if (dtSec > 0.001 && dtSec < 0.25) {
        const instVx = (x - this.lastX) / dtSec;
        const instVy = (y - this.lastY) / dtSec;
        this.smoothedVx = this.smoothedVx * 0.72 + instVx * 0.28;
        this.smoothedVy = this.smoothedVy * 0.72 + instVy * 0.28;
      }
    }

    this.lastEvalTime = serverNow;
    this.lastX = x;
    this.lastY = y;

    return {
      x,
      y,
      vx: this.smoothedVx,
      vy: this.smoothedVy,
      pressing,
      hasSample: true,
    };
  }
}
