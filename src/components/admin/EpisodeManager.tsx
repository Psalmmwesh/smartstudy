import { useState, type FormEvent } from 'react'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { ensure, unwrap } from '../../lib/db'
import { formatClock, parseClock } from '../../lib/format'
import { thumbnailUrl } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import { parseVideoInput } from '../../lib/videoInput'
import Modal from '../Modal'
import { Icon } from '../student/icons'
import { Alert, Badge, Button, ConfirmButton, EmptyState, ErrorPanel, Skeleton, TextAreaField, TextField, Toggle } from '../ui'
import ImageUploadField, { deleteThumbnail } from './ImageUploadField'

async function loadEpisodes(unitId: string) {
  return unwrap(
    await supabase
      .from('episodes')
      .select(
        'id, title, description, position, duration_seconds, is_published, thumbnail_path, video_resources(id, title, source_type, youtube_video_id, external_url, is_unlisted, position, is_published)',
      )
      .eq('unit_id', unitId)
      .order('position')
      .order('position', { referencedTable: 'video_resources' }),
  )
}

type EpisodeItem = Awaited<ReturnType<typeof loadEpisodes>>[number]

type EpisodeDraft = {
  id: string | null
  title: string
  description: string
  duration: string
  published: boolean
  thumbnail: string | null
}

type VideoDraft = { title: string; source: string; unlisted: boolean; published: boolean }

export default function EpisodeManager({ unitId, unitLabel }: { unitId: string; unitLabel: string }) {
  const { data, error, loading, reload } = useAsyncData(() => loadEpisodes(unitId), [unitId])
  const actions = useAdminActions()

  const [draft, setDraft] = useState<EpisodeDraft | null>(null)
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  const [videoDraft, setVideoDraft] = useState<VideoDraft>({ title: '', source: '', unlisted: true, published: true })
  const [videoErrors, setVideoErrors] = useState<Record<string, string>>({})

  const episodes = data ?? []

  function openEpisode(item?: EpisodeItem) {
    setDraftErrors({})
    actions.clearError()
    setDraft({
      id: item?.id ?? null,
      title: item?.title ?? '',
      description: item?.description ?? '',
      duration: item?.duration_seconds ? formatClock(item.duration_seconds) : '',
      published: item?.is_published ?? false,
      thumbnail: item?.thumbnail_path ?? null,
    })
  }

  async function closeEpisode() {
    const original = episodes.find((item) => item.id === draft?.id)?.thumbnail_path ?? null
    if (draft?.thumbnail && draft.thumbnail !== original) await deleteThumbnail(draft.thumbnail)
    setDraft(null)
  }

  async function saveEpisode(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    const found: Record<string, string> = {}
    if (!draft.title.trim()) found.title = 'Enter the episode title.'
    let seconds: number | null = null
    if (draft.duration.trim()) {
      seconds = parseClock(draft.duration)
      if (seconds === null) found.duration = 'Use a length like 23:30 or 1:05:00.'
    }
    setDraftErrors(found)
    if (Object.keys(found).length > 0) return

    const original = episodes.find((item) => item.id === draft.id)
    const nextPosition = episodes.reduce((max, item) => Math.max(max, item.position), 0) + 1
    const values = {
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      duration_seconds: seconds,
      is_published: draft.published,
      thumbnail_path: draft.thumbnail,
    }

    const savedId = await actions.run(
      async () => {
        if (draft.id) {
          ensure(await supabase.from('episodes').update(values).eq('id', draft.id))
          return draft.id
        }
        const result = await supabase
          .from('episodes')
          .insert({ ...values, unit_id: unitId, position: nextPosition })
          .select('id')
          .single()
        ensure(result)
        return result.data!.id
      },
      (id) => ({
        action: draft.id ? 'Updated episode' : 'Added episode',
        entityType: 'episode',
        entityId: id,
        details: { label: `${unitLabel}: ${values.title}` },
      }),
    )
    if (!savedId) return

    if (original?.thumbnail_path && original.thumbnail_path !== draft.thumbnail) {
      await deleteThumbnail(original.thumbnail_path)
    }
    setDraft(null)
    if (!draft.id) setOpenId(savedId)
    reload()
  }

  async function togglePublished(item: EpisodeItem) {
    const next = !item.is_published
    const done = await actions.run(
      async () => ensure(await supabase.from('episodes').update({ is_published: next }).eq('id', item.id)),
      () => ({
        action: next ? 'Published episode' : 'Unpublished episode',
        entityType: 'episode',
        entityId: item.id,
        details: { label: `${unitLabel}: ${item.title}` },
      }),
    )
    if (done !== null) reload()
  }

  async function removeEpisode(item: EpisodeItem) {
    const done = await actions.run(
      async () => {
        ensure(await supabase.from('episodes').delete().eq('id', item.id))
        // Close the gap so positions stay 1, 2, 3 and so on.
        await renumber(episodes.filter((entry) => entry.id !== item.id))
      },
      () => ({
        action: 'Deleted episode',
        entityType: 'episode',
        entityId: item.id,
        details: { label: `${unitLabel}: ${item.title}` },
      }),
    )
    if (done !== null) {
      await deleteThumbnail(item.thumbnail_path)
      reload()
    }
  }

  /** Writes positions 1..n, touching only the episodes whose position actually changes. */
  async function renumber(ordered: EpisodeItem[]) {
    for (let index = 0; index < ordered.length; index += 1) {
      const wanted = index + 1
      if (ordered[index].position !== wanted) {
        ensure(await supabase.from('episodes').update({ position: wanted }).eq('id', ordered[index].id))
      }
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= episodes.length) return
    const ordered = [...episodes]
    ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
    const moved = episodes[index]
    const done = await actions.run(
      async () => renumber(ordered),
      () => ({
        action: 'Reordered episodes',
        entityType: 'episode',
        entityId: moved.id,
        details: { label: `${unitLabel}: ${moved.title} moved ${direction === -1 ? 'up' : 'down'}` },
      }),
    )
    if (done !== null) reload()
  }

  async function addVideo(event: FormEvent, episode: EpisodeItem) {
    event.preventDefault()
    const found: Record<string, string> = {}
    const parsed = parseVideoInput(videoDraft.source)
    if (!videoDraft.title.trim()) found.title = 'Name this video, for example "Part 1".'
    if (!parsed.ok) found.source = parsed.message
    setVideoErrors(found)
    if (Object.keys(found).length > 0 || !parsed.ok) return

    const nextPosition = episode.video_resources.reduce((max, item) => Math.max(max, item.position), 0) + 1
    const title = videoDraft.title.trim()
    const done = await actions.run(
      async () => {
        const result = await supabase
          .from('video_resources')
          .insert({
            episode_id: episode.id,
            title,
            source_type: parsed.source_type,
            youtube_video_id: parsed.youtube_video_id,
            external_url: parsed.external_url,
            is_unlisted: parsed.source_type === 'YOUTUBE' ? videoDraft.unlisted : false,
            position: nextPosition,
            is_published: videoDraft.published,
          })
          .select('id')
          .single()
        ensure(result)
        return result.data!.id
      },
      (id) => ({
        action: 'Added video',
        entityType: 'video_resource',
        entityId: id,
        details: { label: `${unitLabel}: ${episode.title}, ${title}` },
      }),
    )
    if (done) {
      setVideoDraft({ title: '', source: '', unlisted: true, published: true })
      reload()
    }
  }

  async function toggleVideo(episode: EpisodeItem, video: EpisodeItem['video_resources'][number]) {
    const next = !video.is_published
    const done = await actions.run(
      async () => ensure(await supabase.from('video_resources').update({ is_published: next }).eq('id', video.id)),
      () => ({
        action: next ? 'Published video' : 'Unpublished video',
        entityType: 'video_resource',
        entityId: video.id,
        details: { label: `${unitLabel}: ${episode.title}, ${video.title}` },
      }),
    )
    if (done !== null) reload()
  }

  async function removeVideo(episode: EpisodeItem, video: EpisodeItem['video_resources'][number]) {
    const done = await actions.run(
      async () => ensure(await supabase.from('video_resources').delete().eq('id', video.id)),
      () => ({
        action: 'Deleted video',
        entityType: 'video_resource',
        entityId: video.id,
        details: { label: `${unitLabel}: ${episode.title}, ${video.title}` },
      }),
    )
    if (done !== null) reload()
  }

  return (
    <section aria-labelledby="episodes-heading" className="rounded-2xl border border-line bg-charcoal p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="episodes-heading" className="font-display text-xl font-bold tracking-tight">
          Episodes
        </h2>
        <Button onClick={() => openEpisode()}>
          <Icon name="plus" className="size-4" />
          Add episode
        </Button>
      </div>

      {actions.error && !draft && (
        <Alert tone="error" className="mt-4">
          {actions.error}
        </Alert>
      )}

      <div className="mt-4">
        {error ? (
          <ErrorPanel message={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : episodes.length === 0 ? (
          <EmptyState title="No episodes yet">Add the first episode, then attach its video.</EmptyState>
        ) : (
          <ol className="space-y-3">
            {episodes.map((episode, index) => {
              const open = openId === episode.id
              const image = thumbnailUrl(episode.thumbnail_path)
              return (
                <li key={episode.id} className="rounded-xl border border-line bg-navy">
                  <div className="flex flex-wrap items-center gap-3 p-3">
                    <div className="flex flex-col">
                      <button
                        type="button"
                        aria-label={`Move ${episode.title} up`}
                        disabled={index === 0 || actions.busy}
                        onClick={() => void move(index, -1)}
                        className="grid size-7 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink disabled:opacity-30"
                      >
                        <Icon name="up" className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${episode.title} down`}
                        disabled={index === episodes.length - 1 || actions.busy}
                        onClick={() => void move(index, 1)}
                        className="grid size-7 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink disabled:opacity-30"
                      >
                        <Icon name="down" className="size-4" />
                      </button>
                    </div>

                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-charcoal text-sm font-semibold text-muted">
                      {index + 1}
                    </span>
                    {image && <img src={image} alt="" className="h-12 w-20 rounded-md object-cover" />}

                    <div className="min-w-0 flex-1 basis-48">
                      <p className="truncate font-semibold">{episode.title}</p>
                      <p className="text-xs text-muted">
                        {episode.duration_seconds ? `${formatClock(episode.duration_seconds)}. ` : ''}
                        {episode.video_resources.length} {episode.video_resources.length === 1 ? 'video' : 'videos'}
                      </p>
                    </div>

                    <Badge tone={episode.is_published ? 'success' : 'neutral'}>{episode.is_published ? 'Published' : 'Draft'}</Badge>

                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" className="!px-3 !py-1.5" disabled={actions.busy} onClick={() => void togglePublished(episode)}>
                        {episode.is_published ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => openEpisode(episode)}>
                        <Icon name="edit" className="size-4" />
                        Edit
                      </Button>
                      <Button variant="secondary" className="!px-3 !py-1.5" aria-expanded={open} onClick={() => setOpenId(open ? null : episode.id)}>
                        Videos
                      </Button>
                      <ConfirmButton disabled={actions.busy} onConfirm={() => void removeEpisode(episode)}>
                        Delete
                      </ConfirmButton>
                    </div>
                  </div>

                  {open && (
                    <div className="border-t border-line p-4">
                      {episode.video_resources.length === 0 ? (
                        <p className="text-sm text-muted">No videos yet. Add an unlisted YouTube video or an external link below.</p>
                      ) : (
                        <ul className="mb-4 divide-y divide-line">
                          {episode.video_resources.map((video) => (
                            <li key={video.id} className="flex flex-wrap items-center gap-3 py-2.5">
                              <div className="min-w-0 flex-1 basis-48">
                                <p className="truncate text-sm font-semibold">{video.title}</p>
                                <p className="truncate text-xs text-muted">
                                  {video.source_type === 'YOUTUBE'
                                    ? `YouTube ${video.youtube_video_id}${video.is_unlisted ? ', unlisted' : ''}`
                                    : video.external_url}
                                </p>
                              </div>
                              <Badge tone={video.is_published ? 'success' : 'neutral'}>{video.is_published ? 'Published' : 'Hidden'}</Badge>
                              <Button variant="secondary" className="!px-3 !py-1.5" disabled={actions.busy} onClick={() => void toggleVideo(episode, video)}>
                                {video.is_published ? 'Hide' : 'Show'}
                              </Button>
                              <ConfirmButton disabled={actions.busy} onConfirm={() => void removeVideo(episode, video)}>
                                Delete
                              </ConfirmButton>
                            </li>
                          ))}
                        </ul>
                      )}

                      <form onSubmit={(event) => void addVideo(event, episode)} noValidate className="space-y-3 rounded-xl border border-line bg-charcoal p-4">
                        <p className="text-sm font-semibold">Add a video</p>
                        <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                          <TextField label="Name" placeholder="Part 1" value={videoDraft.title} error={videoErrors.title} onChange={(event) => setVideoDraft({ ...videoDraft, title: event.target.value })} />
                          <TextField
                            label="YouTube ID or video link"
                            placeholder="dQw4w9WgXcQ or https://youtu.be/..."
                            value={videoDraft.source}
                            error={videoErrors.source}
                            hint="Unlisted YouTube videos work best. Other https links open in an embedded player."
                            onChange={(event) => setVideoDraft({ ...videoDraft, source: event.target.value })}
                          />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Toggle label="Unlisted on YouTube" checked={videoDraft.unlisted} onChange={(unlisted) => setVideoDraft({ ...videoDraft, unlisted })} />
                          <Toggle label="Publish now" checked={videoDraft.published} onChange={(published) => setVideoDraft({ ...videoDraft, published })} />
                        </div>
                        <div className="flex justify-end">
                          <Button type="submit" loading={actions.busy}>
                            Add video
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </div>

      {draft && (
        <Modal title={draft.id ? 'Edit episode' : 'Add episode'} onClose={() => void closeEpisode()}>
          <form onSubmit={(event) => void saveEpisode(event)} noValidate className="space-y-4 p-5">
            {actions.error && <Alert tone="error">{actions.error}</Alert>}
            <TextField label="Title" value={draft.title} error={draftErrors.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            <TextAreaField label="Description (optional)" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
            <TextField label="Length (optional)" placeholder="23:30" value={draft.duration} error={draftErrors.duration} onChange={(event) => setDraft({ ...draft, duration: event.target.value })} />
            <ImageUploadField label="Episode thumbnail" folder="episodes" value={draft.thumbnail} onChange={(thumbnail) => setDraft({ ...draft, thumbnail })} disabled={actions.busy} />
            <Toggle label="Published" description="Students only see published episodes." checked={draft.published} onChange={(published) => setDraft({ ...draft, published })} />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => void closeEpisode()}>Cancel</Button>
              <Button type="submit" loading={actions.busy}>Save episode</Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
