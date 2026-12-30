import { useEffect, useRef, useState } from 'react';
import {
  CURSOR_PRESETS,
  type CursorStyle,
} from '@the-cursor-dance/shared';
import { BackgroundCanvas } from './BackgroundCanvas';
import { CursorGraphic, PresetCursorSvg } from './CursorArtwork';
import { EffectsCanvas, type EffectsCanvasHandle } from './EffectsCanvas';
import { IconFireflyBrand } from './Icons';
import { SiteFooter } from './SiteFooter';

interface InvitationViewProps {
  name: string;
  cursor: CursorStyle;
  onNameChange: (name: string) => void;
  onCursorChange: (patch: Partial<CursorStyle>) => void;
  onEnterDance: (danceId: string) => void;
}

const PREVIEW_IDS = ['firefly', 'moth', 'lantern', 'crescent', 'leaf', 'heart', 'sparkle'];

export function InvitationView({
  name,
  cursor,
  onNameChange,
  onCursorChange,
  onEnterDance,
}: InvitationViewProps) {
  const [creating, setCreating] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pointerVisible, setPointerVisible] = useState(false);

  const cursorElRef = useRef<HTMLDivElement | null>(null);
  const effectsRef = useRef<EffectsCanvasHandle | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const onMove = (e: PointerEvent) => {
      setPointerVisible(true);
      const rect = page.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      if (cursorElRef.current) {
        const [hx, hy] = cursor.hotspot ?? [0.5, 0.5];
        cursorElRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(${-hx * 100}%, ${-hy * 100}%)`;
      }
      effectsRef.current?.emitMove('preview', nx, ny, cursor.color, cursor.trail);
    };
    const onLeave = () => setPointerVisible(false);
    page.addEventListener('pointermove', onMove);
    page.addEventListener('pointerleave', onLeave);
    return () => {
      page.removeEventListener('pointermove', onMove);
      page.removeEventListener('pointerleave', onLeave);
    };
  }, [cursor.color, cursor.trail, cursor.hotspot]);

  const handleGenerate = async () => {
    setError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/invitations', { method: 'POST' });
      if (!res.ok) {
        throw new Error('Could not generate an invitation right now.');
      }
      const data = (await res.json()) as { danceId: string; path: string };
      const fullUrl = `${window.location.origin}${data.path}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
      } catch {
        // Clipboard permission can be unavailable on non-HTTPS origins; clearing shows copy button too.
      }
      onEnterDance(data.danceId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setCreating(false);
    }
  };

  const handleAccept = () => {
    setError(null);
    let cleaned = inviteCode.trim().toLowerCase();
    // Allow pasting the full invitation URL too
    const match = /\/d\/([a-z0-9-]+)/i.exec(cleaned);
    if (match) {
      cleaned = match[1].toLowerCase();
    }
    if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(cleaned)) {
      setError('Paste the invitation link or code (like moss-418).');
      return;
    }
    onEnterDance(cleaned);
  };

  return (
    <main ref={pageRef} className="invitation-page">
      <BackgroundCanvas presetId="firefly-woods" />
      <EffectsCanvas ref={effectsRef} />

      <div
        ref={cursorElRef}
        className="dance-cursor"
        style={{
          opacity: pointerVisible ? 1 : 0,
          transition: 'opacity 0.2s ease',
        }}
      >
        <CursorGraphic cursor={cursor} baseSize={26} />
      </div>

      <section className="invitation-card glass-panel" aria-label="The Cursor Dance invitation">
        <div className="brand-mark">
          <IconFireflyBrand size={38} />
        </div>

        <h1 className="invitation-title">The Cursor Dance</h1>
        <p className="invitation-subtitle">
          A quiet woodland clearing for two cursors and a shared song.
          Drift together in real time beneath the fireflies.
        </p>

        <div style={{ textAlign: 'left' }}>
          <label className="field-label" htmlFor="dancer-name">
            Your name
          </label>
          <input
            id="dancer-name"
            className="text-input"
            placeholder="e.g. Fern, Willow, or your name"
            maxLength={24}
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !showJoin) void handleGenerate();
            }}
          />
        </div>

        <div className="cursor-preview-strip" aria-label="Quick cursor choice">
          {PREVIEW_IDS.map((id) => {
            const preset = CURSOR_PRESETS.find((p) => p.id === id);
            if (!preset) return null;
            const active = cursor.presetId === id;
            return (
              <button
                key={id}
                className={`mini-cursor-chip ${active ? 'selected' : ''}`}
                title={preset.label}
                onClick={() =>
                  onCursorChange({
                    presetId: preset.id,
                    color: preset.defaultColor,
                    trail: preset.defaultTrail,
                    hotspot: preset.hotspot,
                    tiltWithVelocity: preset.defaultTilt,
                    customImageUrl: '',
                    frames: [],
                  })
                }
              >
                <PresetCursorSvg presetId={id} color={preset.defaultColor} sizePx={18} />
              </button>
            );
          })}
        </div>

        <div className="invitation-actions">
          <button
            className="btn-lantern"
            onClick={() => void handleGenerate()}
            disabled={creating}
          >
            <IconFireflyBrand size={20} />
            {creating ? 'Lighting the clearing…' : 'Generate invitation to dance'}
          </button>

          {!showJoin ? (
            <button className="quiet-link" onClick={() => setShowJoin(true)}>
              Have an invitation link or code?
            </button>
          ) : (
            <div className="join-row">
              <input
                className="text-input"
                placeholder="moss-418 or full link…"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAccept();
                }}
                autoFocus
                style={{ padding: '10px 14px', fontSize: '0.86rem' }}
              />
              <button className="btn-ghost" onClick={handleAccept} style={{ flexShrink: 0 }}>
                Step in
              </button>
            </div>
          )}
        </div>

        {error && (
          <p style={{ margin: '12px 0 0', fontSize: '0.82rem', color: '#e6a9a0' }}>
            {error}
          </p>
        )}

        <SiteFooter variant="card" />
      </section>
    </main>
  );
}
