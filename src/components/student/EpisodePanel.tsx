import { useCallback, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useBookmarks } from '../../hooks/useBookmarks'
import { useProgressSync } from '../../hooks/useProgressSync'
import { formatClock, formatMinutes } from '../../lib/format'
import type { ProgressRow } from '../../lib/progress'
import { resolveVideoSource } from '../../lib/video'
import { Badge, Button } from '../ui'
import { Icon } from './icons'
import VideoPlayer from './VideoPlayer'

export type VideoItem = {
  id: string
  title: string
  source_type: 'YOUTUBE' | 'EXTERNAL_URL' | 'MP4_STORAGE'
  youtube_video_id: string | null
  external_url: string | null
  storage_path: string | null
  position: number
}

export type LearningEpisode = {
  id: string
  title: string
  description: string | null
  position: number
  duration_seconds: number | null
  video_resources: VideoItem[]
}

type Props = {
  userId: string
  unitId: string
  episode: LearningEpisode
  progress: ProgressRow | undefined
  previousId: string | null
  nextId: string | null
  onSaved: (row: ProgressRow) => void
  /** Start playing at this many seconds (from a note link), instead of resuming. */
  startAt?: number | null
}

const navLink =
  'inline-flex items-center gap-2 rounded-xl border border-line bg-charcoal px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-raised'
const navDisabled =
  'inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-muted opacity-50'

/** One episode: player, save status, completion and previous / next navigation. Mount with key={episode.id}. */
export default function EpisodePanel({ userId, unitId, episode, progress, previousId, nextId, onSaved, startAt = null }: Props) {
  const [partIndex, setPartIndex] = useState(0)
  const sync = useProgressSync({ userId, episodeId: episode.id, initial: progress ?? null, onSaved })

  const bookmarks = useBookmarks()
  const target = { kind: 'episode', id: episode.id } as const
  const bookmarked = bookmarks.has(target)

  // The latest playback position, so "Take a note" can link to the moment being watched.
  const lastPosition = useRef(startAt ?? 0)
  const onTick = useCallback(
    (position: number, duration: number) => {
      lastPosition.current = position
      sync.onTick(position, duration)
    },
    [sync.onTick],
  )
  const onPause = useCallback(
    (position: number, duration: number) => {
      lastPosition.current = position
      sync.onPause(position, duration)
    },
    [sync.onPause],
  )
  const navigate = useNavigate()
  function takeNote() {
    const time = Math.floor(lastPosition.current)
    navigate(`/app/notes?new=1&unit=${unitId}&episode=${episode.id}${time > 0 ? `&t=${time}` : ''}`)
  }

  const video = episode.video_resources[partIndex]
  const completed = progress?.status === 'COMPLETED'
  const resumeAt =
    partIndex === 0 && startAt !== null && startAt > 0
      ? startAt
      : partIndex === 0 && progress?.status === 'IN_PROGRESS' && progress.last_position_seconds > 10
        ? progress.last_position_seconds
        : 0

  const statusText =
    sync.saveState === 'saving'
      ? 'Saving your progress'
      : sync.saveState === 'saved'
        ? 'Progress saved'
        : sync.saveState === 'error'
          ? 'Could not save your progress. We will try again shortly.'
          : resumeAt > 0
            ? `Resumed from ${formatClock(resumeAt)}`
            : ''

  return (
    <div>
      {episode.video_resources.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Video parts">
          {episode.video_resources.map((part, index) => (
            <button
              key={part.id}
              type="button"
              role="tab"
              aria-selected={index === partIndex}
              onClick={() => setPartIndex(index)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                index === partIndex
                  ? 'border-electric bg-electric/10 text-ink'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              {part.title}
            </button>
          ))}
        </div>
      )}

      {video ? (
        <VideoPlayer
          key={video.id}
          source={resolveVideoSource(video)}
          title={`${episode.title}: ${video.title}`}
          startAt={resumeAt}
          fallbackDuration={episode.duration_seconds}
          onPlay={sync.onPlay}
          onTick={onTick}
          onPause={onPause}
          onEnded={sync.onEnded}
        />
      ) : (
        <div className="grid aspect-video w-full place-items-center rounded-2xl border border-dashed border-line bg-charcoal p-6 text-center text-sm text-muted">
          No video has been published for this episode yet.
        </div>
      )}

      <p className="mt-2 min-h-5 text-sm text-muted" role="status" aria-live="polite">
        {statusText}
      </p>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold tracking-tight">{episode.title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>Episode {episode.position}</span>
            {episode.duration_seconds ? <span>{formatMinutes(episode.duration_seconds)}</span> : null}
            {completed && (
              <Badge tone="success">
                <Icon name="check" className="size-3" />
                Completed
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={bookmarked}
            disabled={bookmarks.loading || bookmarks.isPending(target)}
            onClick={() => void bookmarks.toggle(target)}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 ${
              bookmarked ? 'border-electric bg-electric/15 text-electric' : 'border-line text-ink hover:bg-raised'
            }`}
          >
            <Icon name="bookmark" className="size-4" />
            {bookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>
          <button type="button" onClick={takeNote} className={navLink}>
            <Icon name="notes" className="size-4" />
            Take a note
          </button>
          {!completed && (
            <Button variant="secondary" onClick={() => void sync.markComplete()}>
              Mark as complete
            </Button>
          )}
        </div>
      </div>

      {bookmarks.error && <p role="alert" className="mt-2 text-sm text-danger">{bookmarks.error}</p>}

      {episode.description && (
        <p className="mt-4 max-w-3xl whitespace-pre-line leading-relaxed text-muted">{episode.description}</p>
      )}

      <nav className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-label="Episode navigation">
        {previousId ? (
          <Link to={`/app/units/${unitId}/learn/${previousId}`} className={navLink}>
            <Icon name="left" className="size-4" />
            Previous episode
          </Link>
        ) : (
          <span className={navDisabled} aria-disabled="true">
            <Icon name="left" className="size-4" />
            Previous episode
          </span>
        )}

        {nextId ? (
          <Link
            to={`/app/units/${unitId}/learn/${nextId}`}
            className={
              completed
                ? 'inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110'
                : navLink
            }
          >
            Next episode
            <Icon name="right" className="size-4" />
          </Link>
        ) : (
          <span className={navDisabled} aria-disabled="true">
            Next episode
            <Icon name="right" className="size-4" />
          </span>
        )}
      </nav>
    </div>
  )
}
