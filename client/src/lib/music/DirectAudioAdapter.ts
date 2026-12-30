import type { MusicAdapter, MusicAdapterCallbacks } from './MusicAdapter';

export class DirectAudioAdapter implements MusicAdapter {
  private audio: HTMLAudioElement;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private energySmooth = 0;

  constructor(
    url: string,
    private readonly callbacks: MusicAdapterCallbacks,
  ) {
    const audio = new Audio();
    audio.src = url;
    audio.preload = 'auto';
    if (!url.startsWith('/')) {
      audio.crossOrigin = 'anonymous';
    }

    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        this.callbacks.onDuration?.(audio.duration);
      }
      this.callbacks.onReady?.();
    });

    audio.addEventListener('ended', () => {
      this.callbacks.onEnded?.();
    });

    audio.addEventListener('error', () => {
      this.callbacks.onError?.('Could not stream that audio file.');
    });

    this.audio = audio;
  }

  private ensureAnalyser(): void {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return;
    }
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(this.audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      this.audioCtx = ctx;
      this.analyser = analyser;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    } catch {
      // Cross-origin tracks without CORS headers still play fine without FFT analysis
      this.analyser = null;
    }
  }

  async play(): Promise<void> {
    this.ensureAnalyser();
    try {
      await this.audio.play();
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError') {
        this.callbacks.onAutoplayBlocked?.();
      }
    }
  }

  async pause(): Promise<void> {
    this.audio.pause();
  }

  async seek(seconds: number): Promise<void> {
    try {
      this.audio.currentTime = Math.max(0, seconds);
    } catch {
      // metadata not ready yet
    }
  }

  async getCurrentTime(): Promise<number> {
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  async getDuration(): Promise<number> {
    return Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
  }

  setVolume(volume01: number): void {
    this.audio.volume = Math.max(0, Math.min(1, volume01));
  }

  setPlaybackRate(rate: number): void {
    this.audio.playbackRate = Math.max(0.85, Math.min(1.15, rate));
  }

  getEnergy(): number {
    if (!this.analyser || !this.freqBins || this.audio.paused) {
      this.energySmooth *= 0.92;
      return this.energySmooth;
    }
    this.analyser.getByteFrequencyData(this.freqBins);
    // Focus on warm bass + low-mid range for gentle organic glow
    const count = Math.min(18, this.freqBins.length);
    let sum = 0;
    for (let i = 0; i < count; i++) {
      sum += this.freqBins[i];
    }
    const raw = sum / (count * 255);
    this.energySmooth = this.energySmooth * 0.7 + raw * 0.3;
    return this.energySmooth;
  }

  destroy(): void {
    this.audio.pause();
    this.audio.src = '';
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
