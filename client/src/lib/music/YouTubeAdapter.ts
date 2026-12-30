import {
  loadExternalScript,
  type MusicAdapter,
  type MusicAdapterCallbacks,
} from './MusicAdapter';

interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  setVolume(volume: number): void;
  setPlaybackRate(rate: number): void;
  getPlayerState(): number;
  destroy(): void;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export class YouTubeAdapter implements MusicAdapter {
  private player: YTPlayerInstance | null = null;
  private ready = false;
  private destroyed = false;
  private pendingVolume = 0.7;
  private wantPlay = false;

  constructor(
    container: HTMLElement,
    videoId: string,
    private readonly callbacks: MusicAdapterCallbacks,
  ) {
    void this.mount(container, videoId);
  }

  private async mount(container: HTMLElement, videoId: string): Promise<void> {
    try {
      await loadExternalScript(
        'https://www.youtube.com/iframe_api',
        () => Boolean(window.YT && window.YT.Player),
      );
      if (this.destroyed || !window.YT) return;

      const inner = document.createElement('div');
      container.innerHTML = '';
      container.appendChild(inner);

      this.player = new window.YT.Player(inner, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (this.destroyed || !this.player) return;
            this.ready = true;
            this.player.setVolume(Math.round(this.pendingVolume * 100));
            const duration = this.player.getDuration();
            if (duration > 0) {
              this.callbacks.onDuration?.(duration);
            }
            this.callbacks.onReady?.();
            if (this.wantPlay) {
              this.player.playVideo();
            }
          },
          onStateChange: (event) => {
            if (this.destroyed || !this.player) return;
            if (event.data === 0) {
              this.callbacks.onEnded?.();
            } else if (event.data === 1) {
              const duration = this.player.getDuration();
              if (duration > 0) this.callbacks.onDuration?.(duration);
            }
          },
          onError: (event) => {
            if (this.destroyed) return;
            const code = event.data;
            if (code === 101 || code === 150) {
              this.callbacks.onError?.(
                'That YouTube video does not allow embedding. Try another link or an audio file.',
              );
            } else if (code === 100) {
              this.callbacks.onError?.('That YouTube video could not be found.');
            } else {
              this.callbacks.onError?.('Could not play that YouTube video.');
            }
          },
        },
      });
    } catch {
      if (!this.destroyed) {
        this.callbacks.onError?.('Could not reach the YouTube player.');
      }
    }
  }

  async play(): Promise<void> {
    this.wantPlay = true;
    if (!this.ready || !this.player) return;
    this.player.playVideo();
  }

  async pause(): Promise<void> {
    this.wantPlay = false;
    if (!this.ready || !this.player) return;
    this.player.pauseVideo();
  }

  async seek(seconds: number): Promise<void> {
    if (!this.ready || !this.player) return;
    this.player.seekTo(Math.max(0, seconds), true);
  }

  async getCurrentTime(): Promise<number> {
    if (!this.ready || !this.player) return 0;
    const t = this.player.getCurrentTime();
    return Number.isFinite(t) ? t : 0;
  }

  async getDuration(): Promise<number> {
    if (!this.ready || !this.player) return 0;
    const d = this.player.getDuration();
    return Number.isFinite(d) ? d : 0;
  }

  setVolume(volume01: number): void {
    this.pendingVolume = Math.max(0, Math.min(1, volume01));
    if (this.ready && this.player) {
      this.player.setVolume(Math.round(this.pendingVolume * 100));
    }
  }

  setPlaybackRate(rate: number): void {
    if (!this.ready || !this.player) return;
    // YouTube only supports discrete rates cleanly; clamp to closest safe step
    const safeRate = rate < 0.9 ? 0.75 : rate > 1.1 ? 1.25 : 1;
    this.player.setPlaybackRate(safeRate);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // ignore teardown errors
      }
      this.player = null;
    }
  }
}
