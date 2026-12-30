export type MusicSourceType = 'none' | 'youtube' | 'soundcloud' | 'audio';

export interface TrackItem {
  id: string;
  sourceType: Exclude<MusicSourceType, 'none'>;
  url: string;
  mediaId?: string;
  title: string;
  artist?: string;
  durationSec?: number;
  addedBy: string;
}

export interface PlaybackState {
  currentTrack: TrackItem | null;
  queue: TrackItem[];
  isPlaying: boolean;
  anchorMediaTime: number;
  anchorServerTime: number;
  playbackRate: number;
}

export type TrailStyle = 'none' | 'pollen' | 'ribbon' | 'echo';

export type PulseKind = 'ripple' | 'fireflies' | 'heart' | 'star';

export interface CursorFrame {
  url: string;
  delayMs: number;
}

export interface CursorStyle {
  presetId: string;
  color: string;
  size: number;
  trail: TrailStyle;
  tiltWithVelocity: boolean;
  customImageUrl?: string;
  frames?: CursorFrame[];
  hotspot?: [number, number];
}

export interface DancerState {
  id: string;
  name: string;
  cursor: CursorStyle;
  connected: boolean;
}

export interface BackgroundState {
  presetId: string;
  customImageUrl?: string;
  synced: boolean;
  updatedBy: string;
}

export interface DanceSnapshot {
  danceId: string;
  dancers: DancerState[];
  playback: PlaybackState;
  background: BackgroundState;
  serverNow: number;
}

export type DanceErrorCode = 'DANCE_FULL' | 'INVALID_INVITATION' | 'BAD_PAYLOAD';

export type ClientMessage =
  | {
      type: 'dance:join';
      danceId: string;
      name: string;
      rejoinToken?: string;
      cursor?: Partial<CursorStyle>;
    }
  | { type: 'clock:ping'; clientTime: number }
  | {
      type: 'cursor:move';
      x: number;
      y: number;
      seq: number;
      clientTime: number;
      pressing: boolean;
    }
  | { type: 'cursor:pulse'; x: number; y: number; kind: PulseKind }
  | { type: 'cursor:style'; cursor: Partial<CursorStyle> }
  | { type: 'dancer:rename'; name: string }
  | {
      type: 'bg:set';
      presetId: string;
      customImageUrl?: string;
      synced?: boolean;
    }
  | {
      type: 'music:queue_add';
      track: Omit<TrackItem, 'id' | 'addedBy'>;
    }
  | { type: 'music:queue_remove'; trackId: string }
  | { type: 'music:play'; mediaTime?: number }
  | { type: 'music:pause'; mediaTime: number }
  | { type: 'music:seek'; mediaTime: number }
  | { type: 'music:skip' }
  | { type: 'music:ended'; trackId: string };

export type ServerMessage =
  | {
      type: 'dance:joined';
      youId: string;
      rejoinToken: string;
      snapshot: DanceSnapshot;
    }
  | {
      type: 'dance:error';
      code: DanceErrorCode;
      message: string;
    }
  | { type: 'dance:partners'; dancers: DancerState[] }
  | { type: 'clock:pong'; clientTime: number; serverNow: number }
  | {
      type: 'cursor:remote';
      fromId: string;
      x: number;
      y: number;
      seq: number;
      serverNow: number;
      pressing: boolean;
    }
  | {
      type: 'cursor:pulse';
      fromId: string;
      x: number;
      y: number;
      kind: PulseKind;
    }
  | { type: 'bg:state'; background: BackgroundState }
  | { type: 'music:state'; playback: PlaybackState; serverNow: number };

export function computeExpectedMediaTime(
  playback: PlaybackState,
  serverNow: number,
): number {
  if (!playback.currentTrack) return 0;
  if (!playback.isPlaying) {
    return Math.max(0, playback.anchorMediaTime);
  }
  const elapsedSec = (serverNow - playback.anchorServerTime) / 1000;
  const raw = playback.anchorMediaTime + elapsedSec * playback.playbackRate;
  if (
    typeof playback.currentTrack.durationSec === 'number' &&
    playback.currentTrack.durationSec > 0
  ) {
    return Math.min(playback.currentTrack.durationSec, Math.max(0, raw));
  }
  return Math.max(0, raw);
}
