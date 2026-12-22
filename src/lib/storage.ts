import { FunctionsHttpError } from '@supabase/supabase-js'
import type { DocBucket, DocTag, DocType } from '../types/database'
import { supabase } from './supabase'

export const THUMBNAIL_BUCKET = 'thumbnails'
export const MAX_PDF_BYTES = 50 * 1024 * 1024
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024
export const MAX_SIGNED_URL_SECONDS = 10 * 60
export const EPISODE_VIDEO_BUCKET = 'episode-videos'
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024

/** Reject oversized uploads and files without a real PDF header. */
export async function assertValidPdfFile(file: File): Promise<void> {
  if (file.size <= 0) throw new Error('The selected PDF is empty.')
  if (file.size > MAX_PDF_BYTES) throw new Error('PDF files must be 50 MB or smaller.')
  const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer())
  if (header !== '%PDF-') throw new Error('The selected file is not a valid PDF. Its file header is missing.')
}

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  PAST_PAPER: 'Past paper',
  REVISION_NOTES: 'Revision notes',
}

export const DOC_BUCKET_FOR: Record<DocType, DocBucket> = {
  PAST_PAPER: 'past-papers',
  REVISION_NOTES: 'revision-docs',
}

export const DOC_TAGS: DocTag[] = ['SUPPLEMENTARY', 'SPECIAL', 'MODEL_ANSWER']

export const DOC_TAG_LABELS: Record<DocTag, string> = {
  SUPPLEMENTARY: 'Supplementary',
  SPECIAL: 'Special exam',
  MODEL_ANSWER: 'Model answer',
}

export type StoredDocument = {
  bucket: DocBucket
  storage_path: string
}

/** Public URL of an image in the thumbnails bucket, or null when there is no image. */
export function thumbnailUrl(path: string | null | undefined): string | null {
  if (!path) return null
  return supabase.storage.from(THUMBNAIL_BUCKET).getPublicUrl(path).data.publicUrl
}

/** A short-lived link a student can open in an embedded viewer. The buckets are private. */
export async function signedDocumentUrl(doc: StoredDocument, expiresInSeconds = MAX_SIGNED_URL_SECONDS): Promise<string> {
  const requestedExpiry = Number.isFinite(expiresInSeconds) ? Math.floor(expiresInSeconds) : MAX_SIGNED_URL_SECONDS
  const safeExpiry = Math.min(MAX_SIGNED_URL_SECONDS, Math.max(30, requestedExpiry))
  const { data, error } = await supabase.storage
    .from(doc.bucket)
    .createSignedUrl(doc.storage_path, safeExpiry)
  if (error || !data) {
    throw new Error('Could not open this document. It may have been removed. Try again in a moment.')
  }
  return data.signedUrl
}

/** "Software Quality Assurance", 2023 -> "software-quality-assurance-2023.pdf" */
export function downloadFileName(title: string, examYear: number | null): string {
  const base = slugify(title) || 'document'
  return `${examYear ? `${base}-${examYear}` : base}.pdf`
}

/** Fetches a one-minute download link and starts the browser download. */
export async function downloadDocument(doc: StoredDocument & { title: string; exam_year: number | null }) {
  const filename = downloadFileName(doc.title, doc.exam_year)
  const { data, error } = await supabase.storage
    .from(doc.bucket)
    .createSignedUrl(doc.storage_path, 60, { download: filename })
  if (error || !data) {
    throw new Error('Could not start the download. Try again in a moment.')
  }

  const link = document.createElement('a')
  link.href = data.signedUrl
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

/** A short-lived playback link (about 10 minutes) for an uploaded MP4. The bucket is private. */
export async function signedVideoUrl(path: string, expiresInSeconds = MAX_SIGNED_URL_SECONDS): Promise<string> {
  const requested = Number.isFinite(expiresInSeconds) ? Math.floor(expiresInSeconds) : MAX_SIGNED_URL_SECONDS
  const safeExpiry = Math.min(MAX_SIGNED_URL_SECONDS, Math.max(30, requested))
  const { data, error } = await supabase.storage.from(EPISODE_VIDEO_BUCKET).createSignedUrl(path, safeExpiry)
  if (error || !data) {
    throw new Error('Could not load this video. It may have been removed. Try again in a moment.')
  }
  return data.signedUrl
}

/** Client-side check before upload. The Edge Function repeats it on the stored file. */
export function assertValidMp4Selection(file: File): void {
  if (file.size <= 0) throw new Error('The selected video is empty.')
  if (file.size > MAX_VIDEO_BYTES) throw new Error('Videos must be 50 MB or smaller.')
  const nameOk = /\.mp4$/i.test(file.name)
  const typeOk = file.type === 'video/mp4'
  if (!nameOk || !typeOk) throw new Error('Choose an .mp4 video file.')
}

/** "<episodeId>/<timestamp>-<slug>.mp4", the only shape the admin-video-upload function accepts. */
export function episodeVideoPath(episodeId: string, fileName: string): string {
  const base = slugify(fileName.replace(/\.mp4$/i, '')) || 'video'
  return `${episodeId}/${Date.now()}-${base}.mp4`
}

/**
 * Uploads an MP4 to the private episode-videos bucket with progress events.
 * supabase-js upload() has no progress callback, so this talks to the Storage REST endpoint
 * with the signed-in admin's token. Storage RLS still decides who may write.
 */
export async function uploadEpisodeVideo(
  path: string,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Your session has expired. Log in again.')

  const url = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${EPISODE_VIDEO_BUCKET}/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`

  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', url)
    request.setRequestHeader('Authorization', `Bearer ${token}`)
    request.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_ANON_KEY)
    request.setRequestHeader('Content-Type', 'video/mp4')
    request.setRequestHeader('x-upsert', 'false')
    request.setRequestHeader('cache-control', 'max-age=3600')
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(1)
        resolve()
      } else if (request.status === 413) {
        reject(new Error('The server refused this file as too large. Check the project Storage upload limit.'))
      } else if (request.status === 401 || request.status === 403) {
        reject(new Error('You do not have permission to upload videos.'))
      } else {
        reject(new Error('The upload failed. Try again.'))
      }
    }
    request.onerror = () => reject(new Error('The upload failed. Check your connection and try again.'))
    request.onabort = () => reject(new Error('The upload was cancelled.'))
    signal?.addEventListener('abort', () => request.abort(), { once: true })
    request.send(file)
  })
}

/** Asks the admin-video-upload function to check a stored file, or to remove an unused one. */
export async function callVideoFunction(action: 'validate' | 'remove', path: string): Promise<void> {
  const { error } = await supabase.functions.invoke('admin-video-upload', { body: { action, path } })
  if (!error) return
  let message = action === 'validate' ? 'The video could not be checked.' : 'The video file could not be removed.'
  if (error instanceof FunctionsHttpError) {
    try {
      const body = (await error.context.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      // Keep the generic message.
    }
  }
  throw new Error(message)
}
