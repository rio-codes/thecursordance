export interface ClockSample {
  rttMs: number;
  offsetMs: number;
  recordedAt: number;
}

export class ClockSync {
  private samples: ClockSample[] = [];
  private readonly maxSamples: number;
  private readonly now: () => number;

  constructor(options: { maxSamples?: number; now?: () => number } = {}) {
    this.maxSamples = options.maxSamples ?? 10;
    this.now = options.now ?? (() => Date.now());
  }

  recordPong(clientSentMs: number, serverNowMs: number, clientReceivedMs = this.now()): void {
    const rttMs = Math.max(0, clientReceivedMs - clientSentMs);
    const midpointMs = clientSentMs + rttMs / 2;
    const offsetMs = serverNowMs - midpointMs;

    this.samples.push({
      rttMs,
      offsetMs,
      recordedAt: clientReceivedMs,
    });

    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  getOffsetMs(): number {
    if (this.samples.length === 0) return 0;
    const sorted = [...this.samples].sort((a, b) => a.rttMs - b.rttMs);
    const best = sorted.slice(0, Math.min(3, sorted.length));
    const sum = best.reduce((acc, s) => acc + s.offsetMs, 0);
    return sum / best.length;
  }

  getRttMs(): number | null {
    if (this.samples.length === 0) return null;
    const sorted = [...this.samples].sort((a, b) => a.rttMs - b.rttMs);
    return Math.round(sorted[0].rttMs);
  }

  serverNow(localNowMs = this.now()): number {
    return localNowMs + this.getOffsetMs();
  }

  reset(): void {
    this.samples = [];
  }
}
