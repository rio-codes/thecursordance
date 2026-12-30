import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeExpectedMediaTime,
  type PlaybackState,
} from '@the-cursor-dance/shared';
import type { ClockSync } from '../clockSync';
import { DirectAudioAdapter } from './DirectAudioAdapter';
import type { MusicAdapter } from './MusicAdapter';
import { SoundCloudAdapter } from './SoundCloudAdapter';
import { YouTubeAdapter } from './YouTubeAdapter';

export interface MusicSyncOptions {
  playback: PlaybackState;
  clock: ClockSync;
  volume: number;
  embedContainerRef: React.RefObject<HTMLDivElement | null>;
  energyRef: React.MutableRefObject<number>;
  onTrackEnded: (trackId: string) => void;
  onNotice: (message: string) => void;
}

export function useMusicSync({
  playback,
  clock,
  volume,
  embedContainerRef,
  energyRef,
  onTrackEnded,
  onNotice,
}: MusicSyncOptions) {
  const adapterRef = useRef<MusicAdapter | null>(null);
  const loadedTrackKeyRef = useRef<string | null>(null);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const onTrackEndedRef = useRef(onTrackEnded);
  onTrackEndedRef.current = onTrackEnded;
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;

  const syncToAnchor = useCallback(async (forceSeek = false) => {
    const adapter = adapterRef.current;
    const pb = playbackRef.current;
    if (!adapter || !pb.currentTrack) return;

    const expected = computeExpectedMediaTime(pb, clock.serverNow());

    if (!pb.isPlaying) {
      await adapter.pause();
      adapter.setPlaybackRate(1);
      const actual = await adapter.getCurrentTime();
      if (forceSeek || Math.abs(actual - expected) > 0.35) {
        await adapter.seek(expected);
      }
      setCurrentTime(expected);
      return;
    }

    const actual = await adapter.getCurrentTime();
    const drift = expected - actual;

    if (forceSeek || Math.abs(drift) >= 1.5) {
      await adapter.seek(expected);
      adapter.setPlaybackRate(pb.playbackRate);
    } else if (Math.abs(drift) >= 0.25) {
      const nudge = Math.max(-0.08, Math.min(0.08, drift * 0.12));
      adapter.setPlaybackRate(pb.playbackRate + nudge);
    } else {
      adapter.setPlaybackRate(pb.playbackRate);
    }

    await adapter.play();
    setCurrentTime(expected);
  }, [clock]);

  // Mount/unmount adapter when currentTrack changes
  useEffect(() => {
    const track = playback.currentTrack;
    const key = track ? `${track.id}:${track.url}` : null;
    if (key === loadedTrackKeyRef.current) return;

    adapterRef.current?.destroy();
    adapterRef.current = null;
    loadedTrackKeyRef.current = key;
    setCurrentTime(0);
    setDuration(track?.durationSec ?? 0);
    setAutoplayBlocked(false);

    if (embedContainerRef.current) {
      embedContainerRef.current.innerHTML = '';
    }

    if (!track) return;

    const callbacks = {
      onReady: () => {
        void syncToAnchor(true);
      },
      onEnded: () => {
        onTrackEndedRef.current(track.id);
      },
      onDuration: (d: number) => {
        if (d > 0) setDuration(d);
      },
      onAutoplayBlocked: () => {
        setAutoplayBlocked(true);
      },
      onError: (msg: string) => {
        onNoticeRef.current(msg);
      },
    };

    let adapter: MusicAdapter | null = null;
    if (track.sourceType === 'audio') {
      adapter = new DirectAudioAdapter(track.url, callbacks);
    } else if (track.sourceType === 'youtube' && track.mediaId && embedContainerRef.current) {
      adapter = new YouTubeAdapter(embedContainerRef.current, track.mediaId, callbacks);
    } else if (track.sourceType === 'soundcloud' && embedContainerRef.current) {
      adapter = new SoundCloudAdapter(embedContainerRef.current, track.url, callbacks);
    }

    if (adapter) {
      adapter.setVolume(volume);
      adapterRef.current = adapter;
      if (track.sourceType === 'audio') {
        void syncToAnchor(true);
      }
    }
  }, [playback.currentTrack?.id, playback.currentTrack?.url, embedContainerRef, syncToAnchor]);

  // Re-sync whenever play/pause/anchor changes
  useEffect(() => {
    void syncToAnchor(true);
  }, [
    playback.isPlaying,
    playback.anchorMediaTime,
    playback.anchorServerTime,
    syncToAnchor,
  ]);

  // Volume stays strictly local
  useEffect(() => {
    adapterRef.current?.setVolume(volume);
  }, [volume]);

  // Drift check loop + UI clock update
  useEffect(() => {
    const interval = setInterval(() => {
      const pb = playbackRef.current;
      if (!pb.currentTrack) return;
      const expected = computeExpectedMediaTime(pb, clock.serverNow());
      setCurrentTime(expected);
      if (pb.isPlaying) {
        void syncToAnchor(false);
      }
    }, 1000);

    const smoothUi = setInterval(() => {
      const pb = playbackRef.current;
      if (!pb.currentTrack || !pb.isPlaying) return;
      setCurrentTime(computeExpectedMediaTime(pb, clock.serverNow()));
    }, 250);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncToAnchor(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(interval);
      clearInterval(smoothUi);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [clock, syncToAnchor]);

  // Sample real-time audio energy (or soft breathing pulse for iframe embeds)
  useEffect(() => {
    let raf = 0;
    const tick = (t: number) => {
      const adapter = adapterRef.current;
      const pb = playbackRef.current;
      if (adapter?.getEnergy) {
        energyRef.current = adapter.getEnergy();
      } else if (pb.currentTrack && pb.isPlaying) {
        // Gentle organic sway for YouTube/SoundCloud where CORS blocks FFT
        energyRef.current = 0.22 + 0.14 * Math.sin(t * 0.0042) + 0.07 * Math.sin(t * 0.0091);
      } else {
        energyRef.current *= 0.94;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [energyRef]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      adapterRef.current?.destroy();
      adapterRef.current = null;
    };
  }, []);

  const unlockAudio = useCallback(async () => {
    setAutoplayBlocked(false);
    await syncToAnchor(true);
  }, [syncToAnchor]);

  const readCurrentTime = useCallback(async () => {
    const adapter = adapterRef.current;
    if (adapter) {
      const t = await adapter.getCurrentTime();
      if (Number.isFinite(t) && t >= 0) return t;
    }
    return computeExpectedMediaTime(playbackRef.current, clock.serverNow());
  }, [clock]);

  return {
    currentTime,
    duration,
    autoplayBlocked,
    unlockAudio,
    readCurrentTime,
  };
}
