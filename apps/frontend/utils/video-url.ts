import { isValidYoutubeWatchUrl } from '@/lib/api-errors';

const YOUTUBE_ID_PATTERN = /^[\w-]{11}$/;

export function extractYoutubeVideoId(youtubeUrl: string): string {
  const trimmed = youtubeUrl?.trim();
  if (!trimmed) {
    return '';
  }

  try {
    const url = new URL(trimmed);
    const hostname = url.hostname.toLowerCase();

    if (hostname === 'youtu.be') {
      const candidate = url.pathname.slice(1).split('/')[0] || '';
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : '';
    }

    const isYoutubeDomain =
      hostname === 'youtube.com' ||
      hostname === 'www.youtube.com' ||
      hostname === 'm.youtube.com';

    if (isYoutubeDomain && url.pathname === '/watch') {
      const candidate = url.searchParams.get('v') || '';
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : '';
    }

    if (isYoutubeDomain && url.pathname.startsWith('/embed/')) {
      const candidate = url.pathname.slice('/embed/'.length).split('/')[0] || '';
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : '';
    }

    return '';
  } catch {
    return '';
  }
}

export function getEmbedUrl(youtubeUrl: string) {
  if (!youtubeUrl) {
    return '';
  }
  try {
    const url = new URL(youtubeUrl);
    // https://youtu.be/VIDEO_ID
    if (url.hostname === 'youtu.be') {
      return `https://www.youtube.com/embed/${url.pathname.slice(1)}`;
    }

    // https://www.youtube.com/watch?v=VIDEO_ID
    if (url.hostname.includes('youtube.com') && url.pathname === '/watch') {
      const videoId = url.searchParams.get('v');
      return videoId ? `https://www.youtube.com/embed/${videoId}` : '';
    }

    // https://www.youtube.com/embed/VIDEO_ID
    if (url.pathname.startsWith('/embed/')) {
      return url.href;
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Builds the standard 16:9 YouTube thumbnail URL using the same watch/youtu.be
 * validation rule enforced when saving a class (`isValidYoutubeWatchUrl`).
 *
 * @param youtubeUrl - Raw YouTube URL entered by the administrator.
 * @returns Standard `hqdefault.jpg` thumbnail URL, or an empty string when invalid.
 */
export function getYoutubeThumbnailUrl(youtubeUrl?: string | null): string {
  const trimmed = youtubeUrl?.trim() || '';
  if (!trimmed || !isValidYoutubeWatchUrl(trimmed)) {
    return '';
  }
  const videoId = extractYoutubeVideoId(trimmed);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '';
}
