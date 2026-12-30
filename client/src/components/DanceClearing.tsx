import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_BACKGROUND_ID,
  getBackgroundPreset,
  parseMediaUrl,
  type BackgroundState,
  type CursorStyle,
  type DancerState,
  type ImportedCursorEntry,
  type ImportedCursorManifest,
  type PlaybackState,
  type PulseKind,
  type ServerMessage,
} from '@the-cursor-dance/shared';
import { ClockSync } from '../lib/clockSync';
import { CursorInterpolator } from '../lib/cursorInterpolator';
import { useMusicSync } from '../lib/music/useMusicSync';
import { DanceWsClient, type ConnectionStatus } from '../lib/wsClient';
import { BackgroundCanvas } from './BackgroundCanvas';
import { BackgroundPicker } from './BackgroundPicker';
import { CursorGraphic } from './CursorArtwork';
import { CursorPicker } from './CursorPicker';
import { EffectsCanvas, type EffectsCanvasHandle } from './EffectsCanvas';
import { SiteFooter } from './SiteFooter';
import {
  IconCheck,
  IconClose,
  IconCopy,
  IconEye,
  IconEyeOff,
  IconFireflyBrand,
  IconGraceMark,
  IconHeart,
  IconImage,
  IconList,
  IconMusic,
  IconMute,
  IconPause,
  IconPlay,
  IconPlus,
  IconRipple,
  IconSkip,
  IconSparkle,
  IconStar,
  IconTrash,
  IconUpload,
  IconVideo,
  IconVolume,
} from './Icons';

interface DanceClearingProps {
  danceId: string;
  initialName: string;
  initialCursor: CursorStyle;
  onCursorPersist: (cursor: CursorStyle) => void;
  onLeave: () => void;
}

const EMPTY_PLAYBACK: PlaybackState = {
  currentTrack: null,
  queue: [],
  isPlaying: false,
  anchorMediaTime: 0,
  anchorServerTime: 0,
  playbackRate: 1,
};

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function DanceClearing({
  danceId,
  initialName,
  initialCursor,
  onCursorPersist,
  onLeave,
}: DanceClearingProps) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [youId, setYouId] = useState<string | null>(null);
  const [dancers, setDancers] = useState<DancerState[]>([]);
  const [playback, setPlayback] = useState<PlaybackState>(EMPTY_PLAYBACK);
  const [background, setBackground] = useState<BackgroundState>({
    presetId: DEFAULT_BACKGROUND_ID,
    synced: true,
    updatedBy: 'system',
  });
  const [localBgOverride, setLocalBgOverride] = useState<{
    presetId: string;
    customImageUrl?: string;
  } | null>(null);
  const [syncBgWithPartner, setSyncBgWithPartner] = useState(true);
  const [myCursor, setMyCursor] = useState<CursorStyle>(initialCursor);
  const [importedCursors, setImportedCursors] = useState<ImportedCursorEntry[]>([]);

  const [activeDrawer, setActiveDrawer] = useState<'none' | 'bg' | 'cursor'>('none');
  const [zenMode, setZenMode] = useState(false);
  const [fillMode, setFillMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [rttMs, setRttMs] = useState<number | null>(null);

  const [volume, setVolume] = useState(0.7);
  const [muted, setMuted] = useState(false);
  const [showAddTrack, setShowAddTrack] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showEmbed, setShowEmbed] = useState(false);
  const [trackInput, setTrackInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [scrubPreview, setScrubPreview] = useState<number | null>(null);
  const [showGraceModal, setShowGraceModal] = useState(false);
  const showGraceModalRef = useRef(false);
  showGraceModalRef.current = showGraceModal;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const effectsRef = useRef<EffectsCanvasHandle | null>(null);
  const embedContainerRef = useRef<HTMLDivElement | null>(null);
  const audioUploadRef = useRef<HTMLInputElement | null>(null);
  const localCursorRef = useRef<HTMLDivElement | null>(null);
  const remoteCursorRef = useRef<HTMLDivElement | null>(null);
  const energyRef = useRef(0);

  const clockRef = useRef(new ClockSync());
  const interpRef = useRef(new CursorInterpolator());
  const wsRef = useRef<DanceWsClient | null>(null);
  const seqRef = useRef(0);
  const localPosRef = useRef({ x: 0.5, y: 0.5, pressing: false, dirty: false, visible: false });
  const myCursorRef = useRef(myCursor);
  myCursorRef.current = myCursor;

  const partner = useMemo(
    () => dancers.find((d) => d.id !== youId) ?? null,
    [dancers, youId],
  );
  const partnerRef = useRef<DancerState | null>(null);
  partnerRef.current = partner;

  const effectiveBg = localBgOverride ?? background;
  const bgPreset = getBackgroundPreset(effectiveBg.presetId);
  const isLightStage = Boolean(bgPreset.isLight && !effectiveBg.customImageUrl);
  const showGraceEasterEgg =
    effectiveBg.presetId === 'vinyl-cabin' &&
    !effectiveBg.customImageUrl &&
    myCursor.presetId === 'sparkle' &&
    !myCursor.customImageUrl &&
    !myCursor.frames?.length &&
    myCursor.color.toLowerCase() === '#f7d070';

  const showNotice = useCallback((message: string) => {
    setNotice(message);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  // Load any imported X11/GTK cursors manifest
  useEffect(() => {
    fetch('/cursors/imported/manifest.json')
      .then((res) => (res.ok ? res.json() : { cursors: [] }))
      .then((data: ImportedCursorManifest) => {
        if (Array.isArray(data?.cursors)) {
          setImportedCursors(data.cursors);
        }
      })
      .catch(() => {});
  }, []);

  // Music sync hook
  const { currentTime, duration, autoplayBlocked, unlockAudio, readCurrentTime } =
    useMusicSync({
      playback,
      clock: clockRef.current,
      volume: muted ? 0 : volume,
      embedContainerRef,
      energyRef,
      onTrackEnded: (trackId) => {
        wsRef.current?.send({ type: 'music:ended', trackId });
      },
      onNotice: showNotice,
    });

  // WebSocket lifecycle
  useEffect(() => {
    const tokenKey = `tcd_rejoin_${danceId}`;
    const storedToken = sessionStorage.getItem(tokenKey) ?? undefined;

    const sendJoin = () => {
      const token = sessionStorage.getItem(tokenKey) ?? storedToken;
      wsRef.current?.send({
        type: 'dance:join',
        danceId,
        name: initialName || 'Dancer',
        rejoinToken: token,
        cursor: myCursorRef.current,
      });
    };

    const runClockBurst = () => {
      for (let i = 0; i < 4; i++) {
        setTimeout(() => {
          wsRef.current?.send({ type: 'clock:ping', clientTime: Date.now() });
        }, i * 180);
      }
    };

    const client = new DanceWsClient({
      onStatus: (nextStatus) => {
        setStatus(nextStatus);
        if (nextStatus === 'open') {
          sendJoin();
          runClockBurst();
        }
      },
      onRemoteCursor: (msg) => {
        interpRef.current.push({
          x: msg.x,
          y: msg.y,
          seq: msg.seq,
          serverTime: msg.serverNow,
          pressing: msg.pressing,
        });
      },
      onMessage: (msg: ServerMessage) => {
        switch (msg.type) {
          case 'dance:joined':
            sessionStorage.setItem(tokenKey, msg.rejoinToken);
            setYouId(msg.youId);
            setFatalError(null);
            setDancers(msg.snapshot.dancers);
            setPlayback(msg.snapshot.playback);
            setBackground(msg.snapshot.background);
            interpRef.current.reset();
            clockRef.current.recordPong(Date.now(), msg.snapshot.serverNow);
            break;

          case 'dance:error':
            if (msg.code === 'DANCE_FULL' || msg.code === 'INVALID_INVITATION') {
              setFatalError(msg.message);
            } else {
              showNotice(msg.message);
            }
            break;

          case 'dance:partners':
            setDancers(msg.dancers);
            break;

          case 'clock:pong':
            clockRef.current.recordPong(msg.clientTime, msg.serverNow);
            setRttMs(clockRef.current.getRttMs());
            break;

          case 'cursor:pulse': {
            const pColor = partnerRef.current?.cursor.color ?? '#e6a9a0';
            effectsRef.current?.emitPulse(msg.x, msg.y, pColor, msg.kind);
            break;
          }

          case 'bg:state':
            setBackground(msg.background);
            break;

          case 'music:state':
            setPlayback(msg.playback);
            break;
        }
      },
    });

    wsRef.current = client;
    client.connect();

    const pingInterval = setInterval(() => {
      client.send({ type: 'clock:ping', clientTime: Date.now() });
    }, 10_000);

    return () => {
      clearInterval(pingInterval);
      client.close();
      wsRef.current = null;
    };
  }, [danceId, initialName, showNotice]);

  // Real-time 60-144Hz animation loop for both cursors (zero React re-renders!)
  useEffect(() => {
    let raf = 0;
    let lastSendAt = 0;

    const tick = (now: number) => {
      const stage = stageRef.current;
      if (stage) {
        const rect = stage.getBoundingClientRect();

        // Local cursor immediate update
        const lp = localPosRef.current;
        if (localCursorRef.current) {
          if (lp.visible) {
            const [hx, hy] = myCursorRef.current.hotspot ?? [0.5, 0.5];
            const px = lp.x * rect.width;
            const py = lp.y * rect.height;
            const scale = lp.pressing ? 0.88 : 1;
            localCursorRef.current.style.opacity = '1';
            localCursorRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) translate(${-hx * 100}%, ${-hy * 100}%) scale(${scale})`;
          } else {
            localCursorRef.current.style.opacity = '0';
          }
        }

        // Send coalesced local cursor updates up to ~60Hz
        if (lp.dirty && now - lastSendAt >= 16) {
          lp.dirty = false;
          lastSendAt = now;
          wsRef.current?.send({
            type: 'cursor:move',
            x: lp.x,
            y: lp.y,
            seq: seqRef.current++,
            clientTime: Date.now(),
            pressing: lp.pressing,
          });
        }

        // Remote cursor interpolated update
        const remote = partnerRef.current;
        if (remoteCursorRef.current) {
          const rtt = clockRef.current.getRttMs() ?? 30;
          const interpDelay = Math.max(45, Math.min(95, 35 + rtt * 0.6));
          const evalPos = interpRef.current.evaluate(
            clockRef.current.serverNow(),
            interpDelay,
          );

          if (remote && evalPos.hasSample) {
            const [hx, hy] = remote.cursor.hotspot ?? [0.5, 0.5];
            const px = evalPos.x * rect.width;
            const py = evalPos.y * rect.height;
            const speed = Math.hypot(evalPos.vx, evalPos.vy);
            let tilt = 0;
            if (remote.cursor.tiltWithVelocity && speed > 0.05) {
              tilt = Math.max(-28, Math.min(28, evalPos.vx * 26));
            }
            const scale = evalPos.pressing ? 0.88 : 1;
            remoteCursorRef.current.style.opacity = remote.connected ? '1' : '0.4';
            remoteCursorRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) translate(${-hx * 100}%, ${-hy * 100}%) rotate(${tilt.toFixed(1)}deg) scale(${scale})`;
            effectsRef.current?.emitMove(
              remote.id,
              evalPos.x,
              evalPos.y,
              remote.cursor.color,
              remote.cursor.trail,
            );
          } else {
            remoteCursorRef.current.style.opacity = '0';
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Pointer listeners on the clearing
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const toNorm = (e: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      };
    };

    const onMove = (e: PointerEvent) => {
      const { x, y } = toNorm(e);
      localPosRef.current.x = x;
      localPosRef.current.y = y;
      localPosRef.current.visible = true;
      localPosRef.current.dirty = true;
      effectsRef.current?.emitMove(
        'local',
        x,
        y,
        myCursorRef.current.color,
        myCursorRef.current.trail,
      );
    };

    const onDown = (e: PointerEvent) => {
      const { x, y } = toNorm(e);
      localPosRef.current.x = x;
      localPosRef.current.y = y;
      localPosRef.current.pressing = true;
      localPosRef.current.visible = true;
      localPosRef.current.dirty = true;
      effectsRef.current?.emitPulse(x, y, myCursorRef.current.color, 'ripple');
      wsRef.current?.send({ type: 'cursor:pulse', x, y, kind: 'ripple' });
    };

    const onUp = () => {
      localPosRef.current.pressing = false;
      localPosRef.current.dirty = true;
    };

    const onLeave = () => {
      localPosRef.current.visible = false;
      localPosRef.current.pressing = false;
    };

    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    stage.addEventListener('pointerleave', onLeave);

    return () => {
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const triggerReaction = useCallback((kind: PulseKind) => {
    const { x, y } = localPosRef.current;
    effectsRef.current?.emitPulse(x, y, myCursorRef.current.color, kind);
    wsRef.current?.send({ type: 'cursor:pulse', x, y, kind });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'h' || e.key === 'H') {
        setZenMode((z) => !z);
      } else if (e.key === 'Escape') {
        if (showGraceModalRef.current) {
          setShowGraceModal(false);
          return;
        }
        setActiveDrawer('none');
        setShowAddTrack(false);
        setShowQueue(false);
        setZenMode(false);
      } else if (e.key === '1') {
        triggerReaction('ripple');
      } else if (e.key === '2') {
        triggerReaction('fireflies');
      } else if (e.key === '3') {
        triggerReaction('heart');
      } else if (e.key === '4') {
        triggerReaction('star');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerReaction]);

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/d/${danceId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showNotice('Invitation link copied.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice(`Share this link: ${url}`);
    }
  };

  const handleCursorChange = (patch: Partial<CursorStyle>) => {
    setMyCursor((prev) => {
      const next: CursorStyle = { ...prev, ...patch };
      if (patch.customImageUrl === '') delete next.customImageUrl;
      if (Array.isArray(patch.frames) && patch.frames.length === 0) delete next.frames;
      onCursorPersist(next);
      wsRef.current?.send({ type: 'cursor:style', cursor: patch });
      return next;
    });
  };

  const handleSelectBg = (presetId: string) => {
    if (syncBgWithPartner) {
      setLocalBgOverride(null);
      setBackground({ presetId, synced: true, updatedBy: youId ?? 'me' });
      wsRef.current?.send({ type: 'bg:set', presetId, synced: true });
    } else {
      setLocalBgOverride({ presetId });
    }
  };

  const handleSelectCustomBg = (url: string) => {
    if (syncBgWithPartner) {
      setLocalBgOverride(null);
      setBackground({ presetId: 'custom', customImageUrl: url, synced: true, updatedBy: youId ?? 'me' });
      wsRef.current?.send({ type: 'bg:set', presetId: 'custom', customImageUrl: url, synced: true });
    } else {
      setLocalBgOverride({ presetId: 'custom', customImageUrl: url });
    }
  };

  const handleAddTrack = () => {
    const parsed = parseMediaUrl(trackInput);
    if (!parsed) {
      showNotice('Paste a YouTube, SoundCloud, or direct audio (.mp3/.ogg/.wav) link.');
      return;
    }
    wsRef.current?.send({
      type: 'music:queue_add',
      track: {
        sourceType: parsed.sourceType,
        url: parsed.url,
        mediaId: parsed.mediaId,
        title: parsed.fallbackTitle,
      },
    });
    setTrackInput('');
    setShowAddTrack(false);
    showNotice('Added to your shared music.');
  };

  const handleUploadAudio = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      showNotice('Please pick an audio file under 25 MB.');
      return;
    }
    setUploading(true);
    try {
      const res = await fetch(`/api/invitations/${encodeURIComponent(danceId)}/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'audio/mpeg',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = (await res.json()) as { url?: string; title?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? 'Could not upload audio file.');
      }
      wsRef.current?.send({
        type: 'music:queue_add',
        track: {
          sourceType: 'audio',
          url: data.url,
          title: data.title ?? file.name,
        },
      });
      setShowAddTrack(false);
      showNotice(`Queued "${data.title ?? file.name}"`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handlePlayPause = async () => {
    if (!playback.currentTrack) {
      setShowAddTrack(true);
      return;
    }
    if (playback.isPlaying) {
      const t = await readCurrentTime();
      wsRef.current?.send({ type: 'music:pause', mediaTime: t });
    } else {
      const t = await readCurrentTime();
      wsRef.current?.send({ type: 'music:play', mediaTime: t });
    }
  };

  const handleSeekCommit = (seconds: number) => {
    setScrubPreview(null);
    wsRef.current?.send({ type: 'music:seek', mediaTime: seconds });
  };

  if (fatalError) {
    return (
      <main className="invitation-page" style={{ cursor: 'default' }}>
        <BackgroundCanvas presetId="firefly-woods" />
        <section className="invitation-card glass-panel">
          <div className="brand-mark">
            <IconFireflyBrand size={34} />
          </div>
          <h1 className="invitation-title" style={{ fontSize: '2.1rem' }}>
            {fatalError}
          </h1>
          <p className="invitation-subtitle">
            Each clearing in The Cursor Dance is held intimately for two people.
          </p>
          <button className="btn-lantern" onClick={onLeave}>
            Return to the forest
          </button>
          <SiteFooter variant="card" />
        </section>
      </main>
    );
  }

  const displayedTime = scrubPreview ?? currentTime;
  const maxDuration = duration > 0 ? duration : Math.max(displayedTime, 1);

  return (
    <main
      className="clearing-root"
      style={{ backgroundColor: bgPreset.ambientColor }}
    >
      <div
        ref={stageRef}
        className={`stage-frame ${fillMode ? 'fill-mode' : ''}`}
        aria-label="Shared dance clearing"
      >
        {effectiveBg.customImageUrl ? (
          <div
            className="custom-bg-layer"
            style={{ backgroundImage: `url("${effectiveBg.customImageUrl}")` }}
          />
        ) : (
          <BackgroundCanvas presetId={effectiveBg.presetId} energyRef={energyRef} />
        )}

        <EffectsCanvas ref={effectsRef} />

        {/* Partner cursor */}
        <div
          ref={remoteCursorRef}
          className="dance-cursor"
          style={{ opacity: 0, transition: 'opacity 0.25s ease' }}
        >
          {partner && (
            <div className="dance-cursor-inner">
              <CursorGraphic cursor={partner.cursor} baseSize={30} />
              <span className={`dance-cursor-label ${isLightStage ? 'light-stage' : ''}`}>
                {partner.name}
                {!partner.connected ? ' (away)' : ''}
              </span>
            </div>
          )}
        </div>

        {/* Local cursor */}
        <div
          ref={localCursorRef}
          className="dance-cursor"
          style={{ opacity: 0, zIndex: 7 }}
        >
          <div className="dance-cursor-inner">
            <CursorGraphic cursor={myCursor} baseSize={30} />
          </div>
        </div>
      </div>

      {/* Persistent YouTube / SoundCloud embed container */}
      <div
        className={`embed-peek ${
          playback.currentTrack &&
          playback.currentTrack.sourceType !== 'audio' &&
          showEmbed &&
          !zenMode
            ? ''
            : 'minimized'
        }`}
      >
        <div ref={embedContainerRef} style={{ width: '100%', height: '100%' }} />
      </div>

      {/* Zen mode restore */}
      {zenMode && (
        <button
          className="btn-ghost glass-pill zen-restore-btn hud-interactive"
          onClick={() => setZenMode(false)}
          title="Show controls (H)"
        >
          <IconEye width={15} height={15} />
          Show controls
        </button>
      )}

      {/* Toast notice */}
      {notice && (
        <div className="toast-banner glass-panel" role="status">
          {notice}
        </div>
      )}

      {/* Main HUD */}
      <div className={`hud-layer ${zenMode ? 'hidden' : ''}`}>
        {/* Top bar */}
        <div className="hud-top">
          <div className="hud-group glass-pill hud-interactive">
            <button className="brand-chip" onClick={onLeave} title="Back to invitation page">
              <IconFireflyBrand size={20} />
              The Cursor Dance
            </button>
            <button
              className="invite-code-btn"
              onClick={() => void handleCopyInvite()}
              title="Copy invitation link"
            >
              {copied ? <IconCheck width={13} height={13} /> : <IconCopy width={13} height={13} />}
              {danceId}
            </button>
          </div>

          <div className="hud-group glass-pill hud-interactive">
            <span className="partner-dot">
              <span
                className="firefly-pip online"
                style={{ backgroundColor: myCursor.color, color: myCursor.color }}
              />
              {initialName || 'You'}
            </span>
            {partner ? (
              <span className="partner-dot">
                <span
                  className={`firefly-pip ${partner.connected ? 'online' : ''}`}
                  style={{
                    backgroundColor: partner.connected ? partner.cursor.color : '#696e64',
                  }}
                />
                {partner.name}
              </span>
            ) : (
              <span className="partner-dot" style={{ color: 'var(--ink-dim)' }}>
                <span className="firefly-pip" style={{ backgroundColor: '#6b7063' }} />
                Waiting for partner
              </span>
            )}
            <span className="rtt-tag">
              {status === 'open'
                ? rttMs !== null
                  ? `${rttMs}ms`
                  : 'synced'
                : status === 'reconnecting'
                  ? 'reconnecting…'
                  : 'connecting…'}
            </span>
          </div>

          <div className="hud-group glass-pill hud-interactive">
            <button
              className={`btn-ghost ${activeDrawer === 'bg' ? 'active' : ''}`}
              onClick={() => setActiveDrawer((d) => (d === 'bg' ? 'none' : 'bg'))}
              style={{ padding: '6px 11px', fontSize: '0.8rem' }}
            >
              <IconImage width={14} height={14} />
              Backdrop
            </button>
            <button
              className={`btn-ghost ${activeDrawer === 'cursor' ? 'active' : ''}`}
              onClick={() => setActiveDrawer((d) => (d === 'cursor' ? 'none' : 'cursor'))}
              style={{ padding: '6px 11px', fontSize: '0.8rem' }}
            >
              <IconSparkle width={14} height={14} />
              Cursor
            </button>
            <button
              className="btn-ghost"
              onClick={() => setFillMode((f) => !f)}
              title="Toggle 16:9 aligned clearing vs full window"
              style={{ padding: '6px 10px', fontSize: '0.78rem' }}
            >
              {fillMode ? 'Fit' : 'Fill'}
            </button>
            <button
              className="icon-btn"
              onClick={() => setZenMode(true)}
              title="Hide controls (H)"
              aria-label="Hide controls"
            >
              <IconEyeOff width={15} height={15} />
            </button>
          </div>
        </div>

        {/* Gentle invitation whisper when alone */}
        {!partner && activeDrawer === 'none' && (
          <div className="waiting-whisper glass-pill">
            <div style={{ marginBottom: 6 }}>
              <IconFireflyBrand size={26} />
            </div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.35rem',
                marginBottom: 4,
              }}
            >
              Waiting for your partner…
            </div>
            <p style={{ margin: '0 0 14px', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Send them this invitation link so both fireflies can share the clearing.
            </p>
            <button className="btn-lantern" onClick={() => void handleCopyInvite()} style={{ padding: '9px 18px', fontSize: '0.84rem' }}>
              {copied ? <IconCheck width={15} height={15} /> : <IconCopy width={15} height={15} />}
              {copied ? 'Invitation copied' : 'Copy invitation link'}
            </button>
          </div>
        )}

        {/* Reaction buttons (keys 1-4) */}
        <div className="reaction-row hud-interactive">
          <button className="icon-btn glass-pill" onClick={() => triggerReaction('ripple')} title="Ripple (1)">
            <IconRipple width={15} height={15} />
          </button>
          <button className="icon-btn glass-pill" onClick={() => triggerReaction('fireflies')} title="Firefly burst (2)">
            <IconSparkle width={15} height={15} />
          </button>
          <button className="icon-btn glass-pill" onClick={() => triggerReaction('heart')} title="Hearts (3)">
            <IconHeart width={15} height={15} />
          </button>
          <button className="icon-btn glass-pill" onClick={() => triggerReaction('star')} title="Stars (4)">
            <IconStar width={15} height={15} />
          </button>
        </div>

        {/* Customization drawers */}
        {activeDrawer === 'bg' && (
          <BackgroundPicker
            activePresetId={effectiveBg.presetId}
            customImageUrl={effectiveBg.customImageUrl}
            syncWithPartner={syncBgWithPartner}
            onSelectPreset={handleSelectBg}
            onSelectCustomImage={handleSelectCustomBg}
            onToggleSync={(s) => {
              setSyncBgWithPartner(s);
              if (s) setLocalBgOverride(null);
            }}
            onClose={() => setActiveDrawer('none')}
            onNotice={showNotice}
          />
        )}

        {activeDrawer === 'cursor' && (
          <CursorPicker
            cursor={myCursor}
            importedCursors={importedCursors}
            onChange={handleCursorChange}
            onClose={() => setActiveDrawer('none')}
            onNotice={showNotice}
          />
        )}

        {/* Bottom Music2gether-style Dock */}
        <div className="hud-bottom">
          {autoplayBlocked && (
            <button
              className="btn-lantern hud-interactive"
              onClick={() => void unlockAudio()}
              style={{ padding: '9px 20px', fontSize: '0.84rem' }}
            >
              <IconMusic width={15} height={15} />
              Tap to awaken the music
            </button>
          )}

          {showAddTrack && (
            <div className="music-popover glass-panel hud-interactive">
              <div style={{ fontSize: '0.84rem', fontWeight: 500 }}>
                Add a song to share
              </div>
              <div className="join-row">
                <input
                  className="text-input"
                  placeholder="YouTube, SoundCloud, or direct .mp3/.ogg link…"
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTrack();
                  }}
                  autoFocus
                  style={{ padding: '9px 14px', fontSize: '0.84rem' }}
                />
                <button className="btn-lantern" onClick={handleAddTrack} style={{ padding: '9px 16px', fontSize: '0.84rem' }}>
                  Add
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn-ghost"
                  onClick={() => audioUploadRef.current?.click()}
                  disabled={uploading}
                  style={{ fontSize: '0.8rem' }}
                >
                  <IconUpload width={14} height={14} />
                  {uploading ? 'Uploading audio…' : 'Upload audio file (max 25 MB, audio-reactive glow)'}
                </button>
                <input
                  ref={audioUploadRef}
                  type="file"
                  accept="audio/*"
                  hidden
                  onChange={(e) => {
                    void handleUploadAudio(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          )}

          {showQueue && (
            <div className="music-popover glass-panel hud-interactive">
              <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                Up next ({playback.queue.length})
              </div>
              {playback.queue.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--ink-dim)' }}>
                  Nothing queued yet. Add a song for both of you.
                </div>
              ) : (
                playback.queue.map((item) => (
                  <div key={item.id} className="queue-item">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--ink-dim)' }}>
                        {item.sourceType} · added by {item.addedBy}
                      </div>
                    </div>
                    <button
                      className="icon-btn"
                      onClick={() =>
                        wsRef.current?.send({ type: 'music:queue_remove', trackId: item.id })
                      }
                      aria-label={`Remove ${item.title}`}
                    >
                      <IconTrash width={14} height={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="music-dock glass-pill hud-interactive">
            <div className="music-controls">
              <button
                className="icon-btn primary"
                onClick={() => void handlePlayPause()}
                aria-label={playback.isPlaying ? 'Pause' : 'Play'}
              >
                {playback.isPlaying ? <IconPause width={16} height={16} /> : <IconPlay width={16} height={16} />}
              </button>
              <button
                className="icon-btn"
                onClick={() => wsRef.current?.send({ type: 'music:skip' })}
                aria-label="Next song"
                title="Next song"
              >
                <IconSkip width={16} height={16} />
              </button>
            </div>

            <div className="music-info">
              <div className="music-title-row">
                <span className="music-title">
                  {playback.currentTrack ? playback.currentTrack.title : 'No song playing — add one to share'}
                </span>
                <span className="music-time">
                  {playback.currentTrack ? `${formatTime(displayedTime)} / ${formatTime(duration)}` : '0:00'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={maxDuration}
                step={0.5}
                value={Math.min(displayedTime, maxDuration)}
                disabled={!playback.currentTrack}
                onChange={(e) => setScrubPreview(Number(e.target.value))}
                onMouseUp={(e) => handleSeekCommit(Number((e.target as HTMLInputElement).value))}
                onTouchEnd={(e) => handleSeekCommit(Number((e.target as HTMLInputElement).value))}
                className="scrubber"
                aria-label="Seek timeline"
              />
            </div>

            <div className="volume-wrap">
              <button
                className="icon-btn"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute' : 'Mute'}
                style={{ width: 28, height: 28 }}
              >
                {muted || volume === 0 ? <IconMute width={15} height={15} /> : <IconVolume width={15} height={15} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setMuted(false);
                  setVolume(Number(e.target.value));
                }}
                className="scrubber"
                aria-label="Local volume"
              />
            </div>

            <div className="music-controls">
              {playback.currentTrack && playback.currentTrack.sourceType !== 'audio' && (
                <button
                  className={`icon-btn ${showEmbed ? 'active' : ''}`}
                  onClick={() => setShowEmbed((s) => !s)}
                  title="Toggle embedded player"
                  aria-label="Toggle embedded player"
                  style={showEmbed ? { color: 'var(--firefly-core)' } : undefined}
                >
                  <IconVideo width={15} height={15} />
                </button>
              )}
              <button
                className="icon-btn"
                onClick={() => {
                  setShowQueue((q) => !q);
                  setShowAddTrack(false);
                }}
                title="Shared queue"
                aria-label="Shared queue"
                style={showQueue ? { color: 'var(--firefly-core)' } : undefined}
              >
                <IconList width={16} height={16} />
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  setShowAddTrack((a) => !a);
                  setShowQueue(false);
                }}
                title="Add song"
                aria-label="Add song"
                style={showAddTrack ? { color: 'var(--firefly-core)' } : undefined}
              >
                <IconPlus width={17} height={17} />
              </button>
            </div>
          </div>

          <SiteFooter variant="clearing" lightStage={isLightStage} />
        </div>

        {showGraceEasterEgg && (
          <button
            className="grace-easter-egg hud-interactive"
            onClick={() => setShowGraceModal(true)}
            aria-label="Open secret keepsake"
          >
            <IconGraceMark size={30} />
          </button>
        )}
      </div>

      {showGraceModal && (
        <div
          className="grace-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Secret keepsake"
          onClick={() => setShowGraceModal(false)}
        >
          <div
            className="grace-modal-frame glass-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="icon-btn grace-modal-close"
              onClick={() => setShowGraceModal(false)}
              aria-label="Close"
            >
              <IconClose width={16} height={16} />
            </button>
            <img
              src="/easter-egg/grace.jpeg"
              alt="A glowing golden figure seated by a lantern in a cozy greenhouse library"
              className="grace-modal-img"
            />
          </div>
        </div>
      )}
    </main>
  );
}
