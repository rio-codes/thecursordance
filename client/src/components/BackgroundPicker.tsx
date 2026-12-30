import { useRef, useState } from 'react';
import { BACKGROUND_PRESETS, isSafeImageUrl } from '@the-cursor-dance/shared';
import { IconClose, IconUpload } from './Icons';

interface BackgroundPickerProps {
  activePresetId: string;
  customImageUrl?: string;
  syncWithPartner: boolean;
  onSelectPreset: (presetId: string) => void;
  onSelectCustomImage: (url: string) => void;
  onToggleSync: (synced: boolean) => void;
  onClose: () => void;
  onNotice: (message: string) => void;
}

export function BackgroundPicker({
  activePresetId,
  customImageUrl,
  syncWithPartner,
  onSelectPreset,
  onSelectCustomImage,
  onToggleSync,
  onClose,
  onNotice,
}: BackgroundPickerProps) {
  const [urlInput, setUrlInput] = useState(
    customImageUrl && !customImageUrl.startsWith('data:') ? customImageUrl : '',
  );
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotice('Please pick an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size > 2_000_000) {
      onNotice('Please keep backdrop images under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSelectCustomImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const applyUrl = () => {
    const trimmed = urlInput.trim();
    if (!isSafeImageUrl(trimmed)) {
      onNotice('Please paste a valid https:// image link.');
      return;
    }
    onSelectCustomImage(trimmed);
  };

  return (
    <aside className="drawer-panel glass-panel hud-interactive" aria-label="Choose backdrop">
      <div className="drawer-header">
        <h2 className="drawer-title">Clearing Backdrop</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close backdrop picker">
          <IconClose />
        </button>
      </div>

      <label className="toggle-row">
        <span>Share backdrop with partner</span>
        <input
          type="checkbox"
          checked={syncWithPartner}
          onChange={(e) => onToggleSync(e.target.checked)}
          style={{ accentColor: '#f7d070', width: 16, height: 16 }}
        />
      </label>

      <div>
        <p className="section-label">Atmospheres</p>
        <div className="bg-grid">
          {BACKGROUND_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className={`bg-tile ${activePresetId === preset.id ? 'active' : ''}`}
              onClick={() => onSelectPreset(preset.id)}
            >
              <div className="bg-swatch" style={{ background: preset.preview }} />
              <div className="bg-tile-meta">
                <div className="bg-tile-name">{preset.label}</div>
                <div className="bg-tile-mood">{preset.mood}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="section-label">Your own image</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="join-row">
            <input
              type="url"
              className="text-input"
              placeholder="Paste image link…"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyUrl();
              }}
              style={{ padding: '8px 12px', fontSize: '0.82rem' }}
            />
            <button className="btn-ghost" onClick={applyUrl} style={{ padding: '8px 12px' }}>
              Use
            </button>
          </div>
          <button
            className="btn-ghost"
            onClick={() => fileRef.current?.click()}
            style={{ width: '100%' }}
          >
            <IconUpload width={15} height={15} />
            Upload an image
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </aside>
  );
}
