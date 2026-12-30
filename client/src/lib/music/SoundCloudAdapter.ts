import {
  loadExternalScript,
  type MusicAdapter,
  type MusicAdapterCallbacks,
} from './MusicAdapter';

interface SCWidgetInstance {
  bind(event: string, listener: () => void): void;
  play(): void;
  pause(): void;
  seekTo(ms: number): void;
  setVolume(volume: number): void;
  getPosition(cb: (ms: number) => void): void;
  getDuration(cb: (ms: number) => void): void;
  getCurrentSound(cb: (sound: { title?: string } | null) => void): void;
}

interface SCGlobal {
  Widget: ((iframe: HTMLIFrameElement) => SCWidgetInstance) & {
    Events: {
      READY: string;
      FINISH: string;
      ERROR: string;
      PLAY: string;
    };
  };
}

declare global {
  interface Window {
    SC?: SCGlobal;
  }
}

export class SoundCloudAdapter implements MusicAdapter {
  private widget: SCWidgetInstance | null = null;
  private ready = false;
  private destroyed = false;
  private pendingVolume = 0.7;
  private wantPlay = false;

  constructor(
    container: HTMLElement,
    trackUrl: string,
    private readonly callbacks: MusicAdapterCallbacks,
  ) {
    void this.mount(container, trackUrl);
  }

  private async mount(container: HTMLElement, trackUrl: string): Promise<void> {
    try {
      await loadExternalScript(
        'https://w.soundcloud.com/player/api.js',
        () => Boolean(window.SC && window.SC.Widget),
      );
      if (this.destroyed || !window.SC) return;

      const iframe = document.createElement('iframe');
      iframe.allow = 'autoplay';
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.src =
        `https://w.soundcloud.com/player/?url=${encodeURIComponent(trackUrl)}` +
        `&color=%23f7d070&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`;
      container.innerHTML = '';
      container.appendChild(iframe);

      const widget = window.SC.Widget(iframe);
      this.widget = widget;

      widget.bind(window.SC.Widget.Events.READY, () => {
        if (this.destroyed) return;
        this.ready = true;
        widget.setVolume(Math.round(this.pendingVolume * 100));
        widget.getDuration((ms) => {
          if (!this.destroyed && ms > 0) this.callbacks.onDuration?.(ms / 1000);
        });
        widget.getCurrentSound((sound) => {
          if (!this.destroyed && sound?.title) {
            this.callbacks.onMetadata?.(sound.title);
          }
        });
        this.callbacks.onReady?.();
        if (this.wantPlay) {
          widget.play();
        }
      });

      widget.bind(window.SC.Widget.Events.FINISH, () => {
        if (!this.destroyed) this.callbacks.onEnded?.();
      });

      widget.bind(window.SC.Widget.Events.ERROR, () => {
        if (!this.destroyed) {
          this.callbacks.onError?.('Could not play that SoundCloud track.');
        }
      });
    } catch {
      if (!this.destroyed) {
        this.callbacks.onError?.('Could not reach the SoundCloud player.');
      }
    }
  }

  async play(): Promise<void> {
    this.wantPlay = true;
    if (!this.ready || !this.widget) return;
    this.widget.play();
  }

  async pause(): Promise<void> {
    this.wantPlay = false;
    if (!this.ready || !this.widget) return;
    this.widget.pause();
  }

  async seek(seconds: number): Promise<void> {
    if (!this.ready || !this.widget) return;
    this.widget.seekTo(Math.max(0, Math.round(seconds * 1000)));
  }

  getCurrentTime(): Promise<number> {
    if (!this.ready || !this.widget) return Promise.resolve(0);
    return new Promise((resolve) => {
      this.widget?.getPosition((ms) => resolve(Number.isFinite(ms) ? ms / 1000 : 0));
    });
  }

  getDuration(): Promise<number> {
    if (!this.ready || !this.widget) return Promise.resolve(0);
    return new Promise((resolve) => {
      this.widget?.getDuration((ms) => resolve(Number.isFinite(ms) ? ms / 1000 : 0));
    });
  }

  setVolume(volume01: number): void {
    this.pendingVolume = Math.max(0, Math.min(1, volume01));
    if (this.ready && this.widget) {
      this.widget.setVolume(Math.round(this.pendingVolume * 100));
    }
  }

  setPlaybackRate(_rate: number): void {
    // SoundCloud Widget API does not expose playbackRate adjustments
  }

  destroy(): void {
    this.destroyed = true;
    this.widget = null;
  }
}
