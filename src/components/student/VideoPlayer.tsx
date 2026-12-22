import { useEffect, useRef, useState } from 'react'
import { signedVideoUrl } from '../../lib/storage'
import type { VideoSource } from '../../lib/video'
import { loadYouTubeApi, YT_STATE, type YouTubePlayer } from '../../lib/youtube'
import { Icon } from './icons'

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const

type Props = {
  source: VideoSource
  title: string
  /** Where to resume, in seconds. Read once when the video loads. */
  startAt: number
  fallbackDuration: number | null
  onPlay: () => void
  onTick: (position: number, duration: number) => void
  onPause: (position: number, duration: number) => void
  onEnded: (duration: number) => void
}

export default function VideoPlayer(props: Props) {
  const { source, title } = props

  const frameRef = useRef<HTMLDivElement>(null)
  const youtubeHostRef = useRef<HTMLDivElement>(null)
  const youtubePlayerRef = useRef<YouTubePlayer | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const rateRef = useRef(1)

  // Always call the latest callbacks without re-creating the player.
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })

  const [rate, setRate] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const resumeAfterRefresh = useRef<number | null>(null)
  const refreshedOnce = useRef(false)

  const durationOf = (reported: number) =>
    Number.isFinite(reported) && reported > 0 ? reported : (latest.current.fallbackDuration ?? 0)

  // Unlisted YouTube through the IFrame API on youtube-nocookie.com.
  const youtubeId = source.kind === 'youtube' ? source.videoId : null
  useEffect(() => {
    const host = youtubeHostRef.current
    if (!youtubeId || !host) return

    const mount = document.createElement('div')
    mount.style.width = '100%'
    mount.style.height = '100%'
    host.appendChild(mount)

    const handle: { player: YouTubePlayer | null; poll: number | undefined; cancelled: boolean } = {
      player: null,
      poll: undefined,
      cancelled: false,
    }
    const stopPolling = () => {
      if (handle.poll !== undefined) {
        window.clearInterval(handle.poll)
        handle.poll = undefined
      }
    }

    loadYouTubeApi()
      .then((YT) => {
        if (handle.cancelled) return
        handle.player = new YT.Player(mount, {
          host: 'https://www.youtube-nocookie.com',
          videoId: youtubeId,
          width: '100%',
          height: '100%',
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            start: Math.floor(latest.current.startAt),
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              youtubePlayerRef.current = event.target
              event.target.setPlaybackRate(rateRef.current)
            },
            onStateChange: (event) => {
              const player = event.target
              if (event.data === YT_STATE.PLAYING) {
                latest.current.onPlay()
                stopPolling()
                handle.poll = window.setInterval(() => {
                  latest.current.onTick(player.getCurrentTime(), durationOf(player.getDuration()))
                }, 1000)
              } else if (event.data === YT_STATE.PAUSED) {
                stopPolling()
                latest.current.onPause(player.getCurrentTime(), durationOf(player.getDuration()))
              } else if (event.data === YT_STATE.ENDED) {
                stopPolling()
                latest.current.onEnded(durationOf(player.getDuration()))
              }
            },
            onError: () =>
              setLoadError('This video cannot be played. It may have been removed or blocked from embedding.'),
          },
        })
      })
      .catch(() => {
        if (!handle.cancelled) {
          setLoadError('The video player could not be loaded. Check your connection and refresh the page.')
        }
      })

    return () => {
      handle.cancelled = true
      stopPolling()
      youtubePlayerRef.current = null
      try {
        handle.player?.destroy()
      } catch {
        // The player may already be gone if the iframe was removed first.
      }
      mount.remove()
    }
  }, [youtubeId])

  // Uploaded MP4s live in a private bucket: ask for a short-lived signed URL (about 10 minutes).
  const storagePath = source.kind === 'storage' ? source.path : null
  useEffect(() => {
    if (!storagePath) return
    let cancelled = false
    refreshedOnce.current = false
    signedVideoUrl(storagePath)
      .then((url) => {
        if (!cancelled) setSignedUrl(url)
      })
      .catch((cause: unknown) => {
        if (!cancelled) setLoadError(cause instanceof Error ? cause.message : 'This video could not be loaded.')
      })
    return () => {
      cancelled = true
      setSignedUrl(null)
    }
  }, [storagePath])

  /** The signed URL can expire while a video is paused. Fetch a fresh one once and resume in place. */
  async function refreshSignedUrl(position: number) {
    if (!storagePath || refreshedOnce.current) {
      setLoadError('This video file could not be loaded.')
      return
    }
    refreshedOnce.current = true
    try {
      resumeAfterRefresh.current = position
      setSignedUrl(await signedVideoUrl(storagePath))
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'This video could not be loaded.')
    }
  }

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === frameRef.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  function changeRate(next: number) {
    rateRef.current = next
    setRate(next)
    youtubePlayerRef.current?.setPlaybackRate(next)
    if (videoRef.current) videoRef.current.playbackRate = next
  }

  async function toggleFullscreen() {
    const frame = frameRef.current
    if (!frame) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await frame.requestFullscreen()
    } catch {
      // Fullscreen can be refused by the browser; the embedded player's own button still works.
    }
  }

  const fileUrl = source.kind === 'file' ? source.url : source.kind === 'storage' ? signedUrl : null
  const controllable = source.kind === 'youtube' || source.kind === 'file' || source.kind === 'storage'

  return (
    <div>
      <div ref={frameRef} className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
        {source.kind === 'youtube' && <div ref={youtubeHostRef} className="absolute inset-0" />}

        {fileUrl && (
          <video
            ref={videoRef}
            src={fileUrl}
            controlsList={source.kind === 'storage' ? 'nodownload' : undefined}
            onContextMenu={source.kind === 'storage' ? (event) => event.preventDefault() : undefined}
            title={title}
            controls
            playsInline
            preload="metadata"
            className="absolute inset-0 size-full"
            onLoadedMetadata={(event) => {
              const video = event.currentTarget
              video.playbackRate = rateRef.current
              const resumeAt = resumeAfterRefresh.current ?? latest.current.startAt
              resumeAfterRefresh.current = null
              if (resumeAt > 0 && resumeAt < video.duration - 3) video.currentTime = resumeAt
            }}
            onPlay={() => latest.current.onPlay()}
            onTimeUpdate={(event) =>
              latest.current.onTick(event.currentTarget.currentTime, durationOf(event.currentTarget.duration))
            }
            onPause={(event) => {
              const video = event.currentTarget
              if (video.ended) return
              latest.current.onPause(video.currentTime, durationOf(video.duration))
            }}
            onEnded={(event) => latest.current.onEnded(durationOf(event.currentTarget.duration))}
            onError={(event) =>
              source.kind === 'storage'
                ? void refreshSignedUrl(event.currentTarget.currentTime)
                : setLoadError('This video file could not be loaded.')
            }
          />
        )}

        {source.kind === 'storage' && !signedUrl && !loadError && (
          <div className="absolute inset-0 grid place-items-center text-sm text-white/70" role="status">
            Loading video
          </div>
        )}

        {source.kind === 'iframe' && (
          <iframe
            src={source.url}
            title={title}
            className="absolute inset-0 size-full border-0"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}

        {source.kind === 'unsupported' && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/80">
            This episode&apos;s video link is not valid. Ask your lecturer to check it.
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="absolute inset-0 grid place-items-center bg-black/85 p-6 text-center text-sm text-white"
          >
            {loadError}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor="playback-speed" className="text-sm text-muted">
            Speed
          </label>
          <select
            id="playback-speed"
            value={rate}
            disabled={!controllable}
            onChange={(event) => changeRate(Number(event.target.value))}
            className="rounded-lg border border-line bg-navy px-2.5 py-1.5 text-sm text-ink focus:border-electric focus:outline-none disabled:opacity-50"
          >
            {PLAYBACK_RATES.map((option) => (
              <option key={option} value={option}>
                {option === 1 ? 'Normal' : `${option}x`}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm text-ink transition-colors hover:bg-raised"
        >
          <Icon name="expand" className="size-4" />
          {fullscreen ? 'Exit full screen' : 'Full screen'}
        </button>
      </div>

      {source.kind === 'iframe' && (
        <p className="mt-2 text-sm text-muted">
          This video plays in an embedded player, so speed is set inside it and your place is saved when you mark the
          episode complete.
        </p>
      )}
    </div>
  )
}
