import crypto from 'node:crypto';
import {
  DEFAULT_BACKGROUND_ID,
  DEFAULT_CURSOR_STYLE,
  INVITATION_WORDS,
  PARTNER_FALLBACK_COLOR,
  computeExpectedMediaTime,
  isSafeImageUrl,
  isValidDanceId,
  isValidPresetBackground,
  type BackgroundState,
  type ClientMessage,
  type CursorStyle,
  type DanceSnapshot,
  type DancerState,
  type PlaybackState,
  type ServerMessage,
  type TrackItem,
} from '@the-cursor-dance/shared';

export const MAX_DANCERS_PER_INVITATION = 2;
export const RECONNECT_GRACE_MS = 15_000;
export const EMPTY_DANCE_TTL_MS = 30 * 60_000;
export const PLAY_LEAD_BUFFER_MS = 120;

export interface ConnectionSink {
  send(message: ServerMessage): void;
  close(code?: number, reason?: string): void;
}

interface InternalDancer {
  state: DancerState;
  rejoinToken: string;
  sink: ConnectionSink | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  lastPulseAt: number;
  lastMoveAt: number;
}

interface InternalDance {
  danceId: string;
  dancers: Map<string, InternalDancer>;
  playback: PlaybackState;
  background: BackgroundState;
  uploadedFiles: Set<string>;
  lastEndedTrackId: string | null;
  createdAt: number;
  lastActiveAt: number;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

export interface DanceManagerOptions {
  now?: () => number;
  onDanceExpired?: (danceId: string, uploadedFiles: string[]) => void;
  reconnectGraceMs?: number;
  emptyTtlMs?: number;
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(0, Math.min(1, n));
}

function sanitizeName(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return cleaned || fallback;
}

function sanitizeTrail(raw: unknown): CursorStyle['trail'] {
  if (raw === 'none' || raw === 'pollen' || raw === 'ribbon' || raw === 'echo') {
    return raw;
  }
  return DEFAULT_CURSOR_STYLE.trail;
}

function sanitizeColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizeCursor(
  base: CursorStyle,
  patch: Partial<CursorStyle> | undefined,
): CursorStyle {
  if (!patch) return { ...base };
  const next: CursorStyle = {
    presetId:
      typeof patch.presetId === 'string' && patch.presetId.trim().length > 0
        ? patch.presetId.trim().slice(0, 64)
        : base.presetId,
    color: sanitizeColor(patch.color, base.color),
    size:
      typeof patch.size === 'number' && Number.isFinite(patch.size)
        ? Math.max(0.65, Math.min(1.85, patch.size))
        : base.size,
    trail: patch.trail !== undefined ? sanitizeTrail(patch.trail) : base.trail,
    tiltWithVelocity:
      typeof patch.tiltWithVelocity === 'boolean'
        ? patch.tiltWithVelocity
        : base.tiltWithVelocity,
    hotspot:
      Array.isArray(patch.hotspot) &&
      patch.hotspot.length === 2 &&
      Number.isFinite(patch.hotspot[0]) &&
      Number.isFinite(patch.hotspot[1])
        ? [clamp01(patch.hotspot[0]), clamp01(patch.hotspot[1])]
        : base.hotspot,
  };

  if (patch.customImageUrl === '' || patch.customImageUrl === undefined) {
    if (patch.customImageUrl === '') {
      delete next.customImageUrl;
    } else if (base.customImageUrl) {
      next.customImageUrl = base.customImageUrl;
    }
  } else if (isSafeImageUrl(patch.customImageUrl)) {
    next.customImageUrl = patch.customImageUrl;
  }

  if (Array.isArray(patch.frames)) {
    const cleanFrames = patch.frames
      .filter(
        (f) =>
          f &&
          typeof f.url === 'string' &&
          isSafeImageUrl(f.url) &&
          typeof f.delayMs === 'number' &&
          Number.isFinite(f.delayMs),
      )
      .slice(0, 64)
      .map((f) => ({
        url: f.url,
        delayMs: Math.max(16, Math.min(5000, Math.round(f.delayMs))),
      }));
    if (cleanFrames.length > 0) {
      next.frames = cleanFrames;
    }
  } else if (patch.presetId === undefined && base.frames) {
    next.frames = base.frames;
  }

  return next;
}

export class DanceManager {
  private dances = new Map<string, InternalDance>();
  private readonly now: () => number;
  private readonly onDanceExpired?: (danceId: string, uploadedFiles: string[]) => void;
  private readonly reconnectGraceMs: number;
  private readonly emptyTtlMs: number;

  constructor(options: DanceManagerOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.onDanceExpired = options.onDanceExpired;
    this.reconnectGraceMs = options.reconnectGraceMs ?? RECONNECT_GRACE_MS;
    this.emptyTtlMs = options.emptyTtlMs ?? EMPTY_DANCE_TTL_MS;
  }

  createInvitation(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      const word =
        INVITATION_WORDS[crypto.randomInt(0, INVITATION_WORDS.length)];
      const num = crypto.randomInt(100, 999);
      const id = `${word}-${num}`;
      if (!this.dances.has(id)) {
        this.getOrCreateDance(id);
        return id;
      }
    }
    const fallback = `dance-${crypto.randomBytes(3).toString('hex')}`;
    this.getOrCreateDance(fallback);
    return fallback;
  }

  hasDance(danceId: string): boolean {
    return this.dances.has(danceId);
  }

  registerUploadedFile(danceId: string, fileId: string): boolean {
    const dance = this.dances.get(danceId);
    if (!dance) return false;
    dance.uploadedFiles.add(fileId);
    dance.lastActiveAt = this.now();
    return true;
  }

  getSnapshot(danceId: string): DanceSnapshot | null {
    const dance = this.dances.get(danceId);
    if (!dance) return null;
    return this.buildSnapshot(dance);
  }

  joinDance(
    sink: ConnectionSink,
    rawDanceId: string,
    rawName: string,
    rejoinToken?: string,
    cursorPatch?: Partial<CursorStyle>,
  ): { danceId: string; dancerId: string } | null {
    const danceId = rawDanceId.trim().toLowerCase();
    if (!isValidDanceId(danceId)) {
      sink.send({
        type: 'dance:error',
        code: 'INVALID_INVITATION',
        message: 'That invitation link looks incomplete or mistyped.',
      });
      return null;
    }

    const dance = this.getOrCreateDance(danceId);
    if (dance.cleanupTimer) {
      clearTimeout(dance.cleanupTimer);
      dance.cleanupTimer = null;
    }
    dance.lastActiveAt = this.now();

    // Check if returning with a valid rejoin token
    if (rejoinToken) {
      for (const dancer of dance.dancers.values()) {
        if (dancer.rejoinToken === rejoinToken) {
          if (dancer.disconnectTimer) {
            clearTimeout(dancer.disconnectTimer);
            dancer.disconnectTimer = null;
          }
          if (dancer.sink && dancer.sink !== sink) {
            dancer.sink.close(4000, 'Replaced by reconnected tab');
          }
          dancer.sink = sink;
          dancer.state.connected = true;
          dancer.state.name = sanitizeName(rawName, dancer.state.name);
          if (cursorPatch) {
            dancer.state.cursor = sanitizeCursor(dancer.state.cursor, cursorPatch);
          }

          sink.send({
            type: 'dance:joined',
            youId: dancer.state.id,
            rejoinToken: dancer.rejoinToken,
            snapshot: this.buildSnapshot(dance),
          });
          this.broadcastPartners(dance);
          return { danceId, dancerId: dancer.state.id };
        }
      }
    }

    if (dance.dancers.size >= MAX_DANCERS_PER_INVITATION) {
      sink.send({
        type: 'dance:error',
        code: 'DANCE_FULL',
        message: 'This dance is already underway for two.',
      });
      return null;
    }

    const isSecondDancer = dance.dancers.size === 1;
    const dancerId = crypto.randomBytes(6).toString('hex');
    const token = crypto.randomBytes(16).toString('base64url');
    const baseCursor: CursorStyle = {
      ...DEFAULT_CURSOR_STYLE,
      color: isSecondDancer ? PARTNER_FALLBACK_COLOR : DEFAULT_CURSOR_STYLE.color,
    };

    const dancer: InternalDancer = {
      state: {
        id: dancerId,
        name: sanitizeName(rawName, isSecondDancer ? 'Partner' : 'Dancer'),
        cursor: sanitizeCursor(baseCursor, cursorPatch),
        connected: true,
      },
      rejoinToken: token,
      sink,
      disconnectTimer: null,
      lastPulseAt: 0,
      lastMoveAt: 0,
    };

    dance.dancers.set(dancerId, dancer);

    sink.send({
      type: 'dance:joined',
      youId: dancerId,
      rejoinToken: token,
      snapshot: this.buildSnapshot(dance),
    });
    this.broadcastPartners(dance);
    return { danceId, dancerId };
  }

  disconnectDancer(danceId: string, dancerId: string, sink: ConnectionSink): void {
    const dance = this.dances.get(danceId);
    if (!dance) return;
    const dancer = dance.dancers.get(dancerId);
    if (!dancer || dancer.sink !== sink) return;

    dancer.sink = null;
    dancer.state.connected = false;
    dance.lastActiveAt = this.now();
    this.broadcastPartners(dance);

    if (dancer.disconnectTimer) {
      clearTimeout(dancer.disconnectTimer);
    }
    dancer.disconnectTimer = setTimeout(() => {
      const currentDance = this.dances.get(danceId);
      if (!currentDance) return;
      const currentDancer = currentDance.dancers.get(dancerId);
      if (!currentDancer || currentDancer.state.connected) return;

      currentDance.dancers.delete(dancerId);
      this.broadcastPartners(currentDance);

      if (currentDance.dancers.size === 0) {
        this.scheduleDanceExpiry(currentDance);
      }
    }, this.reconnectGraceMs);
  }

  handleMessage(
    danceId: string,
    dancerId: string,
    message: ClientMessage,
  ): void {
    const dance = this.dances.get(danceId);
    if (!dance) return;
    const dancer = dance.dancers.get(dancerId);
    if (!dancer) return;
    const now = this.now();
    dance.lastActiveAt = now;

    switch (message.type) {
      case 'clock:ping': {
        dancer.sink?.send({
          type: 'clock:pong',
          clientTime: message.clientTime,
          serverNow: now,
        });
        return;
      }

      case 'cursor:move': {
        // Guard against runaway flooding (>120 Hz)
        if (now - dancer.lastMoveAt < 7) return;
        dancer.lastMoveAt = now;

        const out: ServerMessage = {
          type: 'cursor:remote',
          fromId: dancerId,
          x: clamp01(message.x),
          y: clamp01(message.y),
          seq: Number.isFinite(message.seq) ? message.seq : 0,
          serverNow: now,
          pressing: Boolean(message.pressing),
        };
        this.broadcast(dance, out, dancerId);
        return;
      }

      case 'cursor:pulse': {
        if (now - dancer.lastPulseAt < 90) return;
        dancer.lastPulseAt = now;
        const kind =
          message.kind === 'fireflies' ||
          message.kind === 'heart' ||
          message.kind === 'star' ||
          message.kind === 'ripple'
            ? message.kind
            : 'ripple';
        this.broadcast(
          dance,
          {
            type: 'cursor:pulse',
            fromId: dancerId,
            x: clamp01(message.x),
            y: clamp01(message.y),
            kind,
          },
          dancerId,
        );
        return;
      }

      case 'cursor:style': {
        dancer.state.cursor = sanitizeCursor(dancer.state.cursor, message.cursor);
        this.broadcastPartners(dance);
        return;
      }

      case 'dancer:rename': {
        dancer.state.name = sanitizeName(message.name, dancer.state.name);
        this.broadcastPartners(dance);
        return;
      }

      case 'bg:set': {
        const synced = message.synced ?? true;
        if (!synced) return;

        if (message.customImageUrl && isSafeImageUrl(message.customImageUrl)) {
          dance.background = {
            presetId: 'custom',
            customImageUrl: message.customImageUrl,
            synced: true,
            updatedBy: dancerId,
          };
        } else if (isValidPresetBackground(message.presetId)) {
          dance.background = {
            presetId: message.presetId,
            synced: true,
            updatedBy: dancerId,
          };
        } else {
          return;
        }
        this.broadcast(dance, { type: 'bg:state', background: dance.background });
        return;
      }

      case 'music:queue_add': {
        const incoming = message.track;
        if (!incoming || typeof incoming.url !== 'string') return;
        if (
          incoming.sourceType !== 'youtube' &&
          incoming.sourceType !== 'soundcloud' &&
          incoming.sourceType !== 'audio'
        ) {
          return;
        }
        const track: TrackItem = {
          id: crypto.randomBytes(5).toString('hex'),
          sourceType: incoming.sourceType,
          url: incoming.url.slice(0, 1000),
          mediaId:
            typeof incoming.mediaId === 'string'
              ? incoming.mediaId.slice(0, 64)
              : undefined,
          title:
            (incoming.title ?? 'Untitled track').replace(/\s+/g, ' ').trim().slice(0, 140) ||
            'Untitled track',
          artist:
            typeof incoming.artist === 'string'
              ? incoming.artist.slice(0, 100)
              : undefined,
          durationSec:
            typeof incoming.durationSec === 'number' &&
            Number.isFinite(incoming.durationSec) &&
            incoming.durationSec > 0
              ? incoming.durationSec
              : undefined,
          addedBy: dancer.state.name,
        };

        if (!dance.playback.currentTrack) {
          dance.lastEndedTrackId = null;
          dance.playback = {
            currentTrack: track,
            queue: dance.playback.queue,
            isPlaying: true,
            anchorMediaTime: 0,
            anchorServerTime: now + PLAY_LEAD_BUFFER_MS,
            playbackRate: 1,
          };
        } else if (dance.playback.queue.length < 50) {
          dance.playback.queue = [...dance.playback.queue, track];
        }
        this.broadcastMusic(dance);
        return;
      }

      case 'music:queue_remove': {
        dance.playback.queue = dance.playback.queue.filter(
          (item) => item.id !== message.trackId,
        );
        this.broadcastMusic(dance);
        return;
      }

      case 'music:play': {
        if (!dance.playback.currentTrack) {
          this.advanceQueue(dance, now);
          return;
        }
        const mediaTime =
          typeof message.mediaTime === 'number' && Number.isFinite(message.mediaTime)
            ? Math.max(0, message.mediaTime)
            : computeExpectedMediaTime(dance.playback, now);
        dance.playback = {
          ...dance.playback,
          isPlaying: true,
          anchorMediaTime: mediaTime,
          anchorServerTime: now + PLAY_LEAD_BUFFER_MS,
        };
        this.broadcastMusic(dance);
        return;
      }

      case 'music:pause': {
        if (!dance.playback.currentTrack) return;
        const mediaTime =
          typeof message.mediaTime === 'number' && Number.isFinite(message.mediaTime)
            ? Math.max(0, message.mediaTime)
            : computeExpectedMediaTime(dance.playback, now);
        dance.playback = {
          ...dance.playback,
          isPlaying: false,
          anchorMediaTime: mediaTime,
          anchorServerTime: now,
        };
        this.broadcastMusic(dance);
        return;
      }

      case 'music:seek': {
        if (!dance.playback.currentTrack) return;
        const mediaTime =
          typeof message.mediaTime === 'number' && Number.isFinite(message.mediaTime)
            ? Math.max(0, message.mediaTime)
            : 0;
        dance.playback = {
          ...dance.playback,
          anchorMediaTime: mediaTime,
          anchorServerTime: dance.playback.isPlaying ? now + PLAY_LEAD_BUFFER_MS : now,
        };
        this.broadcastMusic(dance);
        return;
      }

      case 'music:skip': {
        this.advanceQueue(dance, now);
        return;
      }

      case 'music:ended': {
        const current = dance.playback.currentTrack;
        if (!current || current.id !== message.trackId) return;
        if (dance.lastEndedTrackId === message.trackId) return;
        dance.lastEndedTrackId = message.trackId;
        this.advanceQueue(dance, now);
        return;
      }

      default:
        return;
    }
  }

  updateTrackTitle(
    danceId: string,
    trackUrl: string,
    title: string | undefined,
    artist: string | undefined,
  ): void {
    const dance = this.dances.get(danceId);
    if (!dance || (!title && !artist)) return;
    let changed = false;

    const patch = (item: TrackItem): TrackItem => {
      if (item.url !== trackUrl) return item;
      changed = true;
      return {
        ...item,
        title: title ?? item.title,
        artist: artist ?? item.artist,
      };
    };

    if (dance.playback.currentTrack) {
      dance.playback.currentTrack = patch(dance.playback.currentTrack);
    }
    dance.playback.queue = dance.playback.queue.map(patch);
    if (changed) {
      this.broadcastMusic(dance);
    }
  }

  dispose(): void {
    for (const dance of this.dances.values()) {
      if (dance.cleanupTimer) clearTimeout(dance.cleanupTimer);
      for (const dancer of dance.dancers.values()) {
        if (dancer.disconnectTimer) clearTimeout(dancer.disconnectTimer);
      }
    }
    this.dances.clear();
  }

  private getOrCreateDance(danceId: string): InternalDance {
    const existing = this.dances.get(danceId);
    if (existing) return existing;

    const now = this.now();
    const dance: InternalDance = {
      danceId,
      dancers: new Map(),
      playback: {
        currentTrack: null,
        queue: [],
        isPlaying: false,
        anchorMediaTime: 0,
        anchorServerTime: now,
        playbackRate: 1,
      },
      background: {
        presetId: DEFAULT_BACKGROUND_ID,
        synced: true,
        updatedBy: 'system',
      },
      uploadedFiles: new Set(),
      lastEndedTrackId: null,
      createdAt: now,
      lastActiveAt: now,
      cleanupTimer: null,
    };
    this.dances.set(danceId, dance);
    return dance;
  }

  private advanceQueue(dance: InternalDance, now: number): void {
    const [next, ...rest] = dance.playback.queue;
    if (next) {
      dance.lastEndedTrackId = null;
      dance.playback = {
        currentTrack: next,
        queue: rest,
        isPlaying: true,
        anchorMediaTime: 0,
        anchorServerTime: now + PLAY_LEAD_BUFFER_MS,
        playbackRate: 1,
      };
    } else {
      dance.playback = {
        currentTrack: null,
        queue: [],
        isPlaying: false,
        anchorMediaTime: 0,
        anchorServerTime: now,
        playbackRate: 1,
      };
    }
    this.broadcastMusic(dance);
  }

  private scheduleDanceExpiry(dance: InternalDance): void {
    if (dance.cleanupTimer) clearTimeout(dance.cleanupTimer);
    dance.cleanupTimer = setTimeout(() => {
      const current = this.dances.get(dance.danceId);
      if (!current || current.dancers.size > 0) return;
      this.dances.delete(dance.danceId);
      this.onDanceExpired?.(dance.danceId, [...current.uploadedFiles]);
    }, this.emptyTtlMs);
  }

  private buildSnapshot(dance: InternalDance): DanceSnapshot {
    return {
      danceId: dance.danceId,
      dancers: [...dance.dancers.values()].map((d) => ({ ...d.state })),
      playback: {
        ...dance.playback,
        currentTrack: dance.playback.currentTrack
          ? { ...dance.playback.currentTrack }
          : null,
        queue: dance.playback.queue.map((t) => ({ ...t })),
      },
      background: { ...dance.background },
      serverNow: this.now(),
    };
  }

  private broadcastPartners(dance: InternalDance): void {
    const dancers = [...dance.dancers.values()].map((d) => ({ ...d.state }));
    this.broadcast(dance, { type: 'dance:partners', dancers });
  }

  private broadcastMusic(dance: InternalDance): void {
    this.broadcast(dance, {
      type: 'music:state',
      playback: {
        ...dance.playback,
        currentTrack: dance.playback.currentTrack
          ? { ...dance.playback.currentTrack }
          : null,
        queue: dance.playback.queue.map((t) => ({ ...t })),
      },
      serverNow: this.now(),
    });
  }

  private broadcast(
    dance: InternalDance,
    message: ServerMessage,
    excludeId?: string,
  ): void {
    for (const [id, dancer] of dance.dancers) {
      if (excludeId && id === excludeId) continue;
      dancer.sink?.send(message);
    }
  }
}
