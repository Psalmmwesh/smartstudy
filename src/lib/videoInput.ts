export type VideoInput =
  | { ok: true; source_type: 'YOUTUBE'; youtube_video_id: string; external_url: null }
  | { ok: true; source_type: 'EXTERNAL_URL'; youtube_video_id: null; external_url: string }
  | { ok: false; message: string }

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

/**
 * Accepts an 11-character YouTube ID, any common YouTube link, or another https video link.
 * YouTube links are reduced to their ID so the player always uses the privacy-friendly embed.
 */
export function parseVideoInput(raw: string): VideoInput {
  const text = raw.trim()
  if (!text) return { ok: false, message: 'Paste a YouTube ID or a video link.' }

  if (YOUTUBE_ID.test(text)) {
    return { ok: true, source_type: 'YOUTUBE', youtube_video_id: text, external_url: null }
  }

  let url: URL
  try {
    url = new URL(text)
  } catch {
    return { ok: false, message: 'That is not an 11-character YouTube ID or a valid link.' }
  }

  if (url.protocol !== 'https:') {
    return { ok: false, message: 'Video links must start with https://' }
  }

  let id: string | null = null
  if (url.hostname === 'youtu.be') {
    id = url.pathname.split('/')[1] ?? null
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    const parts = url.pathname.split('/').filter(Boolean)
    if (url.pathname === '/watch') id = url.searchParams.get('v')
    else if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') id = parts[1] ?? null
  }

  if (id !== null) {
    if (!YOUTUBE_ID.test(id)) return { ok: false, message: 'That YouTube link does not contain a valid video ID.' }
    return { ok: true, source_type: 'YOUTUBE', youtube_video_id: id, external_url: null }
  }

  return { ok: true, source_type: 'EXTERNAL_URL', youtube_video_id: null, external_url: url.toString() }
}
