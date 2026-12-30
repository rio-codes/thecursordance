import { useRef } from 'react';
import {
  COZY_SWATCHES,
  CURSOR_PRESETS,
  type CursorStyle,
  type ImportedCursorEntry,
  type TrailStyle,
} from '@the-cursor-dance/shared';
import { CursorGraphic, PresetCursorSvg } from './CursorArtwork';
import { IconClose, IconUpload } from './Icons';

interface CursorPickerProps {
  cursor: CursorStyle;
  importedCursors: ImportedCursorEntry[];
  onChange: (patch: Partial<CursorStyle>) => void;
  onClose: () => void;
  onNotice: (message: string) => void;
}

const TRAILS: { id: TrailStyle; label: string }[] = [
  { id: 'pollen', label: 'Pollen' },
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'echo', label: 'Echo' },
  { id: 'none', label: 'None' },
];

export function CursorPicker({
  cursor,
  importedCursors,
  onChange,
  onClose,
  onNotice,
}: CursorPickerProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotice('Please pick a PNG, SVG, GIF, or WebP cursor image.');
      return;
    }
    if (file.size > 512_000) {
      onNotice('Custom cursor images should stay under 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({
          presetId: 'custom',
          customImageUrl: reader.result,
          frames: [],
          hotspot: [0.5, 0.5],
        });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside className="drawer-panel glass-panel hud-interactive" aria-label="Choose cursor">
      <div className="drawer-header">
        <h2 className="drawer-title">Your Cursor</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close cursor picker">
          <IconClose />
        </button>
      </div>

      <div>
        <p className="section-label">Starter collection</p>
        <div className="cursor-grid">
          {CURSOR_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className={`cursor-tile ${
                cursor.presetId === preset.id && !cursor.customImageUrl && !cursor.frames?.length
                  ? 'active'
                  : ''
              }`}
              onClick={() =>
                onChange({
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
              <PresetCursorSvg
                presetId={preset.id}
                color={preset.id === cursor.presetId ? cursor.color : preset.defaultColor}
                sizePx={22}
              />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      {importedCursors.length > 0 && (
        <div>
          <p className="section-label">Hand-picked X11 / GTK cursors</p>
          <div className="cursor-grid">
            {importedCursors.map((entry) => (
              <button
                key={entry.id}
                className={`cursor-tile ${cursor.presetId === entry.id ? 'active' : ''}`}
                onClick={() =>
                  onChange({
                    presetId: entry.id,
                    frames: entry.frames,
                    hotspot: entry.hotspot,
                    customImageUrl: '',
                    tiltWithVelocity: false,
                  })
                }
              >
                <CursorGraphic
                  cursor={{
                    ...cursor,
                    size: 0.9,
                    frames: entry.frames,
                    customImageUrl: undefined,
                  }}
                  baseSize={26}
                />
                <span>{entry.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="section-label">Glow color</p>
        <div className="swatch-row">
          {COZY_SWATCHES.map((hex) => (
            <button
              key={hex}
              className={`swatch-btn ${cursor.color.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
              style={{ background: hex }}
              onClick={() => onChange({ color: hex })}
              aria-label={`Color ${hex}`}
            />
          ))}
          <input
            type="color"
            value={cursor.color}
            onChange={(e) => onChange({ color: e.target.value })}
            aria-label="Custom color"
            style={{
              width: 26,
              height: 26,
              borderRadius: '50%',
              border: '1px solid rgba(242,236,222,0.2)',
              background: 'transparent',
              padding: 0,
              cursor: 'pointer',
            }}
          />
        </div>
      </div>

      <div>
        <p className="section-label">Trail</p>
        <div className="segmented">
          {TRAILS.map((t) => (
            <button
              key={t.id}
              className={`seg-btn ${cursor.trail === t.id ? 'active' : ''}`}
              onClick={() => onChange({ trail: t.id })}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="toggle-row" style={{ marginBottom: 6 }}>
          <span>Size</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
            {Math.round(cursor.size * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0.7}
          max={1.7}
          step={0.05}
          value={cursor.size}
          onChange={(e) => onChange({ size: Number(e.target.value) })}
          className="scrubber"
        />
      </div>

      <label className="toggle-row">
        <span>Tilt softly with movement</span>
        <input
          type="checkbox"
          checked={cursor.tiltWithVelocity}
          onChange={(e) => onChange({ tiltWithVelocity: e.target.checked })}
          style={{ accentColor: '#f7d070', width: 16, height: 16 }}
        />
      </label>

      <div>
        <button
          className="btn-ghost"
          onClick={() => fileRef.current?.click()}
          style={{ width: '100%' }}
        >
          <IconUpload width={15} height={15} />
          Upload PNG, SVG, GIF, or WebP
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/svg+xml,image/gif,image/webp"
          hidden
          onChange={(e) => {
            handleUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </aside>
  );
}
