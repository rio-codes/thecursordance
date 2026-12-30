import type { MusicSourceType } from '@the-cursor-dance/shared';

export interface ResolvedMetadata {
  title?: string;
  artist?: string;
}

export async function resolveTrackMetadata(
  sourceType: Exclude<MusicSourceType, 'none'>,
  url: string,
): Promise<ResolvedMetadata> {
  if (sourceType === 'audio') {
    return {};
  }

  const endpoint =
    sourceType === 'youtube'
      ? `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
      : `https://soundcloud.com/oembed?url=${encodeURIComponent(url)}&format=json`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return {};
    const data = (await res.json()) as { title?: unknown; author_name?: unknown };
    return {
      title: typeof data.title === 'string' ? data.title.slice(0, 140) : undefined,
      artist:
        typeof data.author_name === 'string'
          ? data.author_name.slice(0, 100)
          : undefined,
    };
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}
