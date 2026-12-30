export interface MusicAdapterCallbacks {
  onReady?: () => void;
  onEnded?: () => void;
  onDuration?: (durationSec: number) => void;
  onAutoplayBlocked?: () => void;
  onError?: (message: string) => void;
  onMetadata?: (title: string) => void;
}

export interface MusicAdapter {
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(seconds: number): Promise<void>;
  getCurrentTime(): Promise<number>;
  getDuration(): Promise<number>;
  setVolume(volume01: number): void;
  setPlaybackRate(rate: number): void;
  getEnergy?(): number;
  destroy(): void;
}

export function loadExternalScript(src: string, globalCheck: () => boolean): Promise<void> {
  if (globalCheck()) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      const startedAt = Date.now();
      const poll = () => {
        if (globalCheck()) return resolve();
        if (Date.now() - startedAt > 12_000) {
          return reject(new Error(`Timed out loading ${src}`));
        }
        setTimeout(poll, 80);
      };
      poll();
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      const startedAt = Date.now();
      const poll = () => {
        if (globalCheck()) return resolve();
        if (Date.now() - startedAt > 12_000) {
          return reject(new Error(`Script loaded but API missing: ${src}`));
        }
        setTimeout(poll, 60);
      };
      poll();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}
