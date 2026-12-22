export type VideoSource =
  | { kind: 'youtube'; videoId: string }
  | { kind: 'file'; url: string }
  | { kind: 'storage'; path: string }
  | { kind: 'iframe'; url: string }
  | { kind: 'unsupported' }

export type VideoResourceInput = {
  source_type: 'YOUTUBE' | 'EXTERNAL_URL' | 'MP4_STORAGE'
  youtube_video_id: string | null
  external_url: string | null
  storage_path?: string | null
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const VIDEO_FILE = /\.(mp4|m4v|webm|ogv|mov)(?:$|[?#])/i

function parseHttps(raw: string): URL | null {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

export function youtubeIdFromUrl(raw: string): string | null {
  const url = parseHttps(raw)
  if (!url) return null
  const host = url.hostname.replace(/^www\./, '')
  let id: string | null = null

  if (host === 'youtu.be') {
    id = url.pathname.slice(1).split('/')[0] || null
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v')
    } else {
      id = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ?? null
    }
  }

  return id && YOUTUBE_ID.test(id) ? id : null
}

function embeddableUrl(raw: string): string | null {
  const url = parseHttps(raw)
  if (!url) return null
  const host = url.hostname.replace(/^www\./, '')

  if (host === 'vimeo.com') {
    const id = url.pathname.match(/^\/(\d+)/)?.[1]
    if (id) return `https://player.vimeo.com/video/${id}`
  }

  if (host === 'drive.google.com') {
    const id = url.pathname.match(/^\/file\/d\/([^/]+)/)?.[1]
    if (id) return `https://drive.google.com/file/d/${id}/preview`
  }

  return url.toString()
}

/**
 * Decides how a video_resources row is played:
 * - unlisted YouTube (by stored ID or any YouTube link) -> YouTube IFrame API on youtube-nocookie.com
 * - uploaded MP4 in the private episode-videos bucket -> native <video> with a short-lived signed URL
 * - direct video file (.mp4, .webm ...) -> native <video>
 * - any other https page (Vimeo, Drive preview, Bunny ...) -> iframe embed
 */
export function resolveVideoSource(resource: VideoResourceInput): VideoSource {
  if (resource.source_type === 'MP4_STORAGE') {
    return resource.storage_path ? { kind: 'storage', path: resource.storage_path } : { kind: 'unsupported' }
  }

  if (resource.youtube_video_id && YOUTUBE_ID.test(resource.youtube_video_id)) {
    return { kind: 'youtube', videoId: resource.youtube_video_id }
  }

  const external = resource.external_url
  if (!external) return { kind: 'unsupported' }

  const youtubeId = youtubeIdFromUrl(external)
  if (youtubeId) return { kind: 'youtube', videoId: youtubeId }

  if (VIDEO_FILE.test(external) && parseHttps(external)) return { kind: 'file', url: external }

  const frame = embeddableUrl(external)
  return frame ? { kind: 'iframe', url: frame } : { kind: 'unsupported' }
}
