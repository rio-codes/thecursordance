import type { CursorFrame, CursorStyle, TrailStyle } from './protocol.js';

export interface BackgroundPreset {
  id: string;
  label: string;
  mood: string;
  preview: string;
  ambientColor: string;
  isLight?: boolean;
}

export interface CursorPreset {
  id: string;
  label: string;
  defaultColor: string;
  defaultTrail: TrailStyle;
  hotspot: [number, number];
  defaultTilt: boolean;
}

export interface ImportedCursorEntry {
  id: string;
  label: string;
  size: number;
  hotspot: [number, number];
  frames: CursorFrame[];
}

export interface ImportedCursorManifest {
  cursors: ImportedCursorEntry[];
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'firefly-woods',
    label: 'Firefly Woods',
    mood: 'Misty pines & drifting gold',
    preview:
      'radial-gradient(circle at 68% 26%, rgba(247,208,112,0.28), transparent 44%), linear-gradient(180deg, #0b1411 0%, #13221c 58%, #0a100d 100%)',
    ambientColor: '#0c1511',
  },
  {
    id: 'starlit-clearing',
    label: 'Starlit Clearing',
    mood: 'Canopy opening beneath stars',
    preview:
      'radial-gradient(circle at 50% 42%, rgba(164,185,222,0.22), transparent 55%), linear-gradient(180deg, #090d1a 0%, #111b2a 60%, #0b1210 100%)',
    ambientColor: '#0b101b',
  },
  {
    id: 'lantern-rain',
    label: 'Lantern Rain',
    mood: 'Warm shelter & soft rain',
    preview:
      'radial-gradient(circle at 24% 22%, rgba(244,179,102,0.34), transparent 45%), radial-gradient(circle at 78% 28%, rgba(244,199,130,0.24), transparent 45%), linear-gradient(180deg, #161411 0%, #1a1f1c 65%, #0e1210 100%)',
    ambientColor: '#121311',
  },
  {
    id: 'moss-aurora',
    label: 'Moss Aurora',
    mood: 'Quiet northern glow',
    preview:
      'radial-gradient(ellipse at 30% 35%, rgba(114,191,158,0.30), transparent 52%), radial-gradient(ellipse at 72% 28%, rgba(168,148,214,0.26), transparent 48%), linear-gradient(180deg, #091213 0%, #0f1f1b 100%)',
    ambientColor: '#0b1514',
  },
  {
    id: 'twilight-pond',
    label: 'Twilight Pond',
    mood: 'Still water catching ripples',
    preview:
      'radial-gradient(circle at 50% 24%, rgba(235,224,196,0.24), transparent 36%), linear-gradient(180deg, #0e1620 0%, #112224 55%, #091214 100%)',
    ambientColor: '#0b161a',
  },
  {
    id: 'vinyl-cabin',
    label: 'Vinyl Cabin',
    mood: 'Hearthlight & warm grooves',
    preview:
      'radial-gradient(circle at 50% 50%, rgba(217,145,87,0.28), rgba(44,29,22,0.5) 45%, #120e0c 100%)',
    ambientColor: '#140f0c',
  },
  {
    id: 'pastel-dusk',
    label: 'Pastel Dusk',
    mood: 'Plum, rose & honey clouds',
    preview:
      'radial-gradient(circle at 25% 32%, rgba(230,169,160,0.38), transparent 52%), radial-gradient(circle at 75% 60%, rgba(184,176,216,0.32), transparent 50%), linear-gradient(160deg, #211a26 0%, #2c2128 52%, #17161e 100%)',
    ambientColor: '#1d1721',
  },
  {
    id: 'parchment-sketch',
    label: 'Parchment',
    mood: 'Soft linen & botanical dots',
    preview:
      'radial-gradient(circle at 50% 35%, #faf6ec 0%, #eee6d5 100%)',
    ambientColor: '#ebe3d1',
    isLight: true,
  },
];

export const CURSOR_PRESETS: CursorPreset[] = [
  {
    id: 'firefly',
    label: 'Firefly',
    defaultColor: '#f7d070',
    defaultTrail: 'pollen',
    hotspot: [0.5, 0.5],
    defaultTilt: true,
  },
  {
    id: 'moth',
    label: 'Luna Moth',
    defaultColor: '#b9d8c2',
    defaultTrail: 'pollen',
    hotspot: [0.5, 0.42],
    defaultTilt: true,
  },
  {
    id: 'lantern',
    label: 'Lantern',
    defaultColor: '#f2b86d',
    defaultTrail: 'echo',
    hotspot: [0.5, 0.35],
    defaultTilt: false,
  },
  {
    id: 'crescent',
    label: 'Crescent',
    defaultColor: '#f2e8c9',
    defaultTrail: 'pollen',
    hotspot: [0.5, 0.5],
    defaultTilt: false,
  },
  {
    id: 'leaf',
    label: 'Fern Leaf',
    defaultColor: '#8eb09b',
    defaultTrail: 'ribbon',
    hotspot: [0.28, 0.22],
    defaultTilt: true,
  },
  {
    id: 'heart',
    label: 'Heart',
    defaultColor: '#e6a9a0',
    defaultTrail: 'pollen',
    hotspot: [0.5, 0.5],
    defaultTilt: false,
  },
  {
    id: 'sparkle',
    label: 'Starlight',
    defaultColor: '#ffe9a8',
    defaultTrail: 'pollen',
    hotspot: [0.5, 0.5],
    defaultTilt: false,
  },
  {
    id: 'orb',
    label: 'Dewdrop',
    defaultColor: '#b8b0d8',
    defaultTrail: 'echo',
    hotspot: [0.5, 0.5],
    defaultTilt: false,
  },
  {
    id: 'arrow',
    label: 'Pointer',
    defaultColor: '#f2ecde',
    defaultTrail: 'ribbon',
    hotspot: [0.16, 0.12],
    defaultTilt: false,
  },
  {
    id: 'paw',
    label: 'Woodland Paw',
    defaultColor: '#d9b99b',
    defaultTrail: 'echo',
    hotspot: [0.5, 0.5],
    defaultTilt: false,
  },
];

export const COZY_SWATCHES = [
  '#f7d070', // firefly gold
  '#fff0bd', // honey glow
  '#8eb09b', // sage mist
  '#b9d8c2', // luna mint
  '#e6a9a0', // lantern rose
  '#b8b0d8', // moonlit lavender
  '#e8b47b', // amber cedar
  '#9bc2cf', // pond mist
  '#f2ecde', // warm parchment
];

export const DEFAULT_CURSOR_STYLE: CursorStyle = {
  presetId: 'firefly',
  color: '#f7d070',
  size: 1,
  trail: 'pollen',
  tiltWithVelocity: true,
  hotspot: [0.5, 0.5],
};

export const PARTNER_FALLBACK_COLOR = '#e6a9a0';

export const DEFAULT_BACKGROUND_ID = 'firefly-woods';

export const INVITATION_WORDS = [
  'moss',
  'fern',
  'pine',
  'glow',
  'mist',
  'dew',
  'moth',
  'bark',
  'reed',
  'vale',
  'moon',
  'wren',
  'dusk',
  'sage',
  'willow',
  'alder',
  'briar',
  'cedar',
  'ember',
  'hazel',
  'linden',
  'sorrel',
];

export function isValidPresetBackground(id: string): boolean {
  return BACKGROUND_PRESETS.some((p) => p.id === id);
}

export function getBackgroundPreset(id: string): BackgroundPreset {
  return BACKGROUND_PRESETS.find((p) => p.id === id) ?? BACKGROUND_PRESETS[0];
}

export function getCursorPreset(id: string): CursorPreset {
  return CURSOR_PRESETS.find((p) => p.id === id) ?? CURSOR_PRESETS[0];
}
