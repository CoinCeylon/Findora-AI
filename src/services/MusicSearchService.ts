/**
 * Dual Keyless Music Discovery Service (JioSaavn Public API Pool + Audius Public Discovery API)
 * Returns direct 320kbps/160kbps .mp4/.m4a and .mp3 CDN stream URLs — ZERO fake/hardcoded tracks.
 */

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  artwork: string;
  streamUrl: string;
  fallbackStreamUrl?: string;
  durationSeconds: number;
  durationLabel: string;
  source: 'jiosaavn' | 'audius';
  bitrate?: string;
  language?: string;
}

export interface MusicDiscoveryChip {
  id: string;
  label: string;
  query: string;
}

export const MUSIC_DISCOVERY_CHIPS: MusicDiscoveryChip[] = [
  { id: 'tamil-hits', label: 'Tamil Hits', query: 'Anirudh AR Rahman Tamil hits' },
  { id: 'sinhala-melody', label: 'Sinhala & Acoustic', query: 'Sinhala acoustic Sri Lanka songs' },
  { id: 'hindi-romance', label: 'Hindi Melodies', query: 'Arijit Singh Shreya Ghoshal' },
  { id: 'english-pop', label: 'English & Chill', query: 'chill pop acoustic english' },
  { id: 'lofi-indie', label: 'Lo-Fi & Indie', query: 'lofi chill beats instrumental' },
];

export function formatTrackDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '--:--';
  const s = Math.floor(totalSeconds);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function isValidHttpsStream(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url.trim());
}

/**
 * Direct client-side fallback to public Audius Discovery API if backend proxy is unavailable.
 */
async function fetchAudiusClientFallback(query: string, limit = 12): Promise<MusicTrack[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const endpoint = query.trim()
      ? `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query.trim())}&app_name=FindoraStreaming`
      : `https://api.audius.co/v1/tracks/trending?app_name=FindoraStreaming`;

    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const items = Array.isArray(json?.data) ? json.data : [];
    const results: MusicTrack[] = [];

    for (const item of items) {
      if (results.length >= limit) break;
      const trackId = typeof item?.id === 'string' ? item.id.trim() : '';
      if (!trackId) continue;
      const dur = Number(item?.duration || 0);
      const artwork =
        (isValidHttpsStream(item?.artwork?.['480x480']) && item.artwork['480x480']) ||
        (isValidHttpsStream(item?.artwork?.['150x150']) && item.artwork['150x150']) ||
        '';

      results.push({
        id: `audius_${trackId}`,
        title: String(item?.title || 'Untitled Track').trim(),
        artist: String(item?.user?.name || 'Audius Artist').trim(),
        album: String(item?.genre || 'Audius Discovery').trim(),
        artwork,
        streamUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=FindoraStreaming`,
        durationSeconds: Number.isFinite(dur) && dur > 0 ? dur : 0,
        durationLabel: formatTrackDuration(dur),
        source: 'audius',
        bitrate: '320kbps MP3',
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Searches real songs via Findora's keyless JioSaavn + Audius backend aggregator (`/api/music/search`),
 * with a direct client-side Audius fallback if the backend request times out.
 * Never returns fake or hardcoded placeholder cards.
 */
export async function searchRealMusicTracks(query: string, limit = 16): Promise<MusicTrack[]> {
  const cleanQuery = query.trim();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);

  try {
    const url = `/api/music/search?q=${encodeURIComponent(cleanQuery)}&limit=${encodeURIComponent(String(limit))}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.ok) {
      const data = await res.json();
      const rawTracks = Array.isArray(data?.tracks) ? data.tracks : Array.isArray(data) ? data : [];
      const validated: MusicTrack[] = rawTracks
        .filter((t: any) => t && typeof t.id === 'string' && isValidHttpsStream(t.streamUrl))
        .map((t: any) => {
          const dur = Number(t.durationSeconds || 0);
          return {
            id: String(t.id),
            title: String(t.title || 'Untitled Track'),
            artist: String(t.artist || 'Unknown Artist'),
            album: String(t.album || 'Single'),
            artwork: isValidHttpsStream(t.artwork) ? t.artwork : '',
            streamUrl: String(t.streamUrl),
            fallbackStreamUrl: isValidHttpsStream(t.fallbackStreamUrl) ? t.fallbackStreamUrl : undefined,
            durationSeconds: Number.isFinite(dur) && dur > 0 ? dur : 0,
            durationLabel: typeof t.durationLabel === 'string' && t.durationLabel ? t.durationLabel : formatTrackDuration(dur),
            source: t.source === 'audius' ? 'audius' : 'jiosaavn',
            bitrate: typeof t.bitrate === 'string' ? t.bitrate : undefined,
            language: typeof t.language === 'string' ? t.language : undefined,
          };
        });

      if (validated.length > 0) {
        return validated;
      }
    }
  } catch {
    // Fall through to direct Audius public discovery API
  } finally {
    window.clearTimeout(timer);
  }

  return fetchAudiusClientFallback(cleanQuery, limit);
}
