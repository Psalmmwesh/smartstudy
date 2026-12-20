import { useRef, useState } from 'react'
import { prepareImage } from '../../lib/image'
import { THUMBNAIL_BUCKET, thumbnailUrl } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import { Alert, Button } from '../ui'

type Props = {
  label: string
  /** Folder inside the thumbnails bucket, for example "units". */
  folder: string
  /** The stored path, or null when there is no image. */
  value: string | null
  onChange: (path: string | null) => void
  disabled?: boolean
}

/**
 * Uploads a resized image to the thumbnails bucket and reports its path. Removing or replacing an
 * image only changes the form; the old file is deleted by `deleteThumbnail` once the form is saved.
 */
export default function ImageUploadField({ label, folder, value, onChange, disabled }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = thumbnailUrl(value)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const image = await prepareImage(file, { maxEdge: 1280 })
      const path = `${folder}/${crypto.randomUUID()}.${image.extension}`
      const form = new FormData()
      form.append('file', image.blob, `thumbnail.${image.extension}`)
      form.append('bucket', THUMBNAIL_BUCKET)
      form.append('path', path)
      const { data: uploaded, error: uploadError } = await supabase.functions.invoke<{ path: string }>(
        'image-upload',
        { body: form },
      )
      if (uploadError || uploaded?.path !== path) {
        throw new Error('The secure image upload service rejected the file. Try again in a moment.')
      }
      onChange(path)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not upload the image.')
    }
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-ink">{label}</p>
      <div className="flex flex-wrap items-center gap-4">
        {url ? (
          <img src={url} alt="" className="h-20 w-36 rounded-xl border border-line object-cover" />
        ) : (
          <div className="grid h-20 w-36 place-items-center rounded-xl border border-dashed border-line text-xs text-muted">
            No image
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label={`${label}: choose a file`}
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <Button
            variant="secondary"
            className="!px-3 !py-2"
            loading={busy}
            disabled={disabled}
            onClick={() => fileRef.current?.click()}
          >
            {value ? 'Replace image' : 'Upload image'}
          </Button>
          {value && (
            <Button variant="ghost" className="!px-3 !py-2" disabled={disabled || busy} onClick={() => onChange(null)}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {error && (
        <Alert tone="error" className="mt-2">
          {error}
        </Alert>
      )}
    </div>
  )
}

/** Deletes an image from the thumbnails bucket. Failures are ignored: an orphan file is harmless. */
export async function deleteThumbnail(path: string | null | undefined): Promise<void> {
  if (!path) return
  await supabase.storage.from(THUMBNAIL_BUCKET).remove([path])
}
