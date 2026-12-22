import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  assertValidMp4Selection,
  callVideoFunction,
  episodeVideoPath,
  uploadEpisodeVideo,
} from '../../lib/storage'
import { Alert, Button } from '../ui'

export type UploadedMp4 = { path: string; name: string; size: number }

type Props = {
  episodeId: string
  value: UploadedMp4 | null
  onChange: (value: UploadedMp4 | null) => void
  disabled?: boolean
  /** A file already saved on a video resource. Detaching it here never deletes it from storage. */
  keepPath?: string | null
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/**
 * Picks an .mp4 (up to 50 MB), uploads it to the private episode-videos bucket with a progress bar,
 * then asks the admin-video-upload function to check the stored file. The parent saves `value.path`
 * as storage_path. A file that is removed here, or that fails the check, is deleted from storage.
 */
export default function AdminMp4Upload({ episodeId, value, onChange, disabled, keepPath }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'checking'>('idle')
  const [error, setError] = useState<string | null>(null)

  // Stop an upload that is still running if the form closes.
  useEffect(() => () => abortRef.current?.abort(), [])

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError(null)

    try {
      assertValidMp4Selection(file)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This file cannot be uploaded.')
      return
    }

    const path = episodeVideoPath(episodeId, file.name)
    const controller = new AbortController()
    abortRef.current = controller
    setProgress(0)
    setPhase('uploading')
    try {
      await uploadEpisodeVideo(path, file, setProgress, controller.signal)
      setPhase('checking')
      try {
        await callVideoFunction('validate', path)
      } catch (cause) {
        // The function deletes a file it rejects. Remove best-effort in case the check itself failed.
        await callVideoFunction('remove', path).catch(() => undefined)
        throw cause
      }
      onChange({ path, name: file.name, size: file.size })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The upload failed. Try again.')
    } finally {
      abortRef.current = null
      setPhase('idle')
    }
  }

  async function discard() {
    if (!value) return
    const old = value
    onChange(null)
    setError(null)
    if (old.path === keepPath) return
    try {
      await callVideoFunction('remove', old.path)
    } catch {
      setError('The file was detached but could not be deleted from storage. It is private and unused.')
    }
  }

  const working = phase !== 'idle'

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept=".mp4,video/mp4"
        className="sr-only"
        aria-label="Choose an MP4 video"
        onChange={(event) => void choose(event)}
        disabled={disabled || working}
      />

      {value ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-navy p-3">
          <div className="min-w-0 flex-1 basis-48">
            <p className="truncate text-sm font-semibold">{value.name}</p>
            <p className="text-xs text-muted">
              {value.size > 0 ? `${formatSize(value.size)}. ` : ''}
              {value.path === keepPath ? 'Current video file.' : 'Uploaded and checked.'}
            </p>
          </div>
          <Button variant="secondary" className="!px-3 !py-1.5" disabled={disabled} onClick={() => void discard()}>
            {value.path === keepPath ? 'Replace file' : 'Remove file'}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" disabled={disabled || working} onClick={() => inputRef.current?.click()}>
            Choose MP4 file
          </Button>
          <p className="text-xs text-muted">One .mp4 file, up to 50 MB.</p>
        </div>
      )}

      {working && (
        <div>
          <div
            role="progressbar"
            aria-label="Video upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={phase === 'uploading' ? Math.round(progress * 100) : 100}
            className="h-2 w-full overflow-hidden rounded-full bg-raised"
          >
            <div
              className="h-full bg-electric transition-[width]"
              style={{ width: `${phase === 'uploading' ? Math.round(progress * 100) : 100}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-muted" role="status">
            <span>
              {phase === 'uploading' ? `Uploading ${Math.round(progress * 100)}%` : 'Checking the video file'}
            </span>
            {phase === 'uploading' && (
              <button type="button" className="underline hover:text-ink" onClick={() => abortRef.current?.abort()}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {error && <Alert tone="error">{error}</Alert>}
    </div>
  )
}
