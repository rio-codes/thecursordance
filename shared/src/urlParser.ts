import type { MusicSourceType } from './protocol.js';

export interface ParsedMediaUrl {
  sourceType: Exclude<MusicSourceType, 'none'>;
  url: string;
  mediaId?: string;
  fallbackTitle: string;
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const DIRECT_AUDIO_EXT_RE = /\.(mp3|wav|ogg|opus|m4a|flac|aac|webm)(\?|#|$)/i;

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (YOUTUBE_ID_RE.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    return id && YOUTUBE_ID_RE.test(id) ? id : null;
  }

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const v = parsed.searchParams.get('v');
    if (v && YOUTUBE_ID_RE.test(v)) return v;

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' ||
        segments[0] === 'shorts' ||
        segments[0] === 'live')
    ) {
      return YOUTUBE_ID_RE.test(segments[1]) ? segments[1] : null;
    }
  }

  return null;
}

export function isSoundCloudUrl(parsed: URL): boolean {
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  return (
    host === 'soundcloud.com' ||
    host === 'm.soundcloud.com' ||
    host === 'on.soundcloud.com'
  );
}

export function parseMediaUrl(rawInput: string): ParsedMediaUrl | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Same-origin uploaded media paths (/api/media/<id>)
  if (/^\/api\/media\/[A-Za-z0-9_-]+$/.test(trimmed)) {
    return {
      sourceType: 'audio',
      url: trimmed,
      fallbackTitle: 'Shared audio',
    };
  }

  // Raw 11-char YouTube video ID
  if (YOUTUBE_ID_RE.test(trimmed)) {
    return {
      sourceType: 'youtube',
      url: `https://www.youtube.com/watch?v=${trimmed}`,
      mediaId: trimmed,
      fallbackTitle: `YouTube (${trimmed})`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const ytId = extractYouTubeId(trimmed);
  if (ytId) {
    return {
      sourceType: 'youtube',
      url: `https://www.youtube.com/watch?v=${ytId}`,
      mediaId: ytId,
      fallbackTitle: `YouTube (${ytId})`,
    };
  }

  if (isSoundCloudUrl(parsed)) {
    const parts = parsed.pathname.split('/').filter(Boolean);
    const slug = parts[parts.length - 1] ?? 'SoundCloud track';
    return {
      sourceType: 'soundcloud',
      url: parsed.toString(),
      fallbackTitle: decodeURIComponent(slug).replace(/[-_]+/g, ' '),
    };
  }

  if (DIRECT_AUDIO_EXT_RE.test(parsed.pathname + parsed.search)) {
    const name = parsed.pathname.split('/').filter(Boolean).pop() ?? 'Audio track';
    return {
      sourceType: 'audio',
      url: parsed.toString(),
      fallbackTitle: decodeURIComponent(name).replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
    };
  }

  return null;
}

export function isSafeImageUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed.length > 3_000_000) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  if (/^\/cursors\/imported\/[A-Za-z0-9_./-]+$/i.test(trimmed)) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidDanceId(raw: string): boolean {
  return /^[a-z0-9][a-z0-9-]{2,31}$/.test(raw);
}
