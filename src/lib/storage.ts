import { FunctionsHttpError } from '@supabase/supabase-js'
import type { DocBucket, DocTag, DocType } from '../types/database'
import { supabase } from './supabase'

export const THUMBNAIL_BUCKET = 'thumbnails'
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024
export const MAX_SIGNED_URL_SECONDS = 10 * 60
export const EPISODE_VIDEO_BUCKET = 'episode-videos'
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024

export const DOCUMENT_EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'md', 'csv', 'zip'] as const
export type DocumentExtension = (typeof DOCUMENT_EXTENSIONS)[number]

/** Value for <input accept>. The real check is assertValidDocumentFile and the Edge Function. */
export const DOCUMENT_ACCEPT = DOCUMENT_EXTENSIONS.map((extension) => `.${extension}`).join(',')

/** Never accepted, even as a middle part of a name such as "report.exe.pdf". */
export const BLOCKED_EXTENSIONS: ReadonlySet<string> = new Set([
  'exe', 'html', 'htm', 'xhtml', 'js', 'mjs', 'cjs', 'bat', 'cmd', 'sh', 'svg', 'php', 'jar', 'msi', 'com', 'scr', 'ps1', 'vbs', 'dll',
])

/** MIME type sent to Storage. Must match the allowed_mime_types set in migration 009. */
export const DOCUMENT_MIME: Record<DocumentExtension, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  zip: 'application/zip',
}

export const DOCUMENT_TYPE_LABELS: Record<DocumentExtension, string> = {
  pdf: 'PDF',
  doc: 'Word',
  docx: 'Word',
  ppt: 'PowerPoint',
  pptx: 'PowerPoint',
  xls: 'Excel',
  xlsx: 'Excel',
  txt: 'Text',
  md: 'Markdown',
  csv: 'CSV',
  zip: 'ZIP',
}

/** Lower-case extension without the dot, or '' when there is none. */
export function fileExtension(name: string): string {
  const base = name.slice(name.lastIndexOf('/') + 1)
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : ''
}

export function isDocumentExtension(value: string): value is DocumentExtension {
  return (DOCUMENT_EXTENSIONS as readonly string[]).includes(value)
}

/** What a stored document is, from the extension kept in its storage_path. Old rows are all PDFs. */
export function documentTypeInfo(pathOrName: string): {
  extension: DocumentExtension
  label: string
  isPdf: boolean
  mime: string
} {
  const found = fileExtension(pathOrName)
  const extension: DocumentExtension = isDocumentExtension(found) ? found : 'pdf'
  return { extension, label: DOCUMENT_TYPE_LABELS[extension], isPdf: extension === 'pdf', mime: DOCUMENT_MIME[extension] }
}

const OLE2 = [0xd0, 0xcf, 0x11, 0xe0]
const ZIP_LOCAL = [0x50, 0x4b, 0x03, 0x04]
const TEXT_SCAN_BYTES = 2 * 1024 * 1024
const MARKUP = /<\s*\/?\s*(script|html|head|body|iframe|object|embed|svg|style|link|meta|form|img|!doctype)\b|javascript\s*:/i

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value)

/**
 * Checks the first bytes of a file against its extension. Returns a message, or null when it looks right.
 * The Edge Function applies the same rules to the stored object; keep the two in step.
 */
export function signatureProblem(extension: DocumentExtension, bytes: Uint8Array): string | null {
  const name = DOCUMENT_TYPE_LABELS[extension]
  switch (extension) {
    case 'pdf': {
      const offset = startsWith(bytes, [0xef, 0xbb, 0xbf]) ? 3 : 0
      const marker = [0x25, 0x50, 0x44, 0x46, 0x2d]
      return marker.every((value, index) => bytes[offset + index] === value)
        ? null
        : 'This is not a valid PDF. Its file header is missing.'
    }
    case 'docx':
    case 'pptx':
    case 'xlsx':
    case 'zip':
      return startsWith(bytes, ZIP_LOCAL) ? null : `This is not a valid .${extension} file (${name} files are ZIP-based).`
    case 'doc':
    case 'ppt':
    case 'xls':
      return startsWith(bytes, OLE2) ? null : `This is not a valid .${extension} file. Its file header does not match.`
    case 'txt':
    case 'md':
    case 'csv': {
      for (const byte of bytes) {
        if (byte === 0 || (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d && byte !== 0x0c)) {
          return 'This looks like a binary file, not plain text.'
        }
      }
      let text: string
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true })
      } catch {
        return 'Text files must be saved as UTF-8.'
      }
      return MARKUP.test(text) ? 'Text files cannot contain HTML or script tags.' : null
    }
  }
}

/** Reject unsupported types, oversized files, dangerous names and files whose content does not match the extension. */
export async function assertValidDocumentFile(file: File): Promise<DocumentExtension> {
  const parts = file.name.toLowerCase().split('.').slice(1)
  if (parts.some((part) => BLOCKED_EXTENSIONS.has(part))) throw new Error('This file type is not allowed.')
  const extension = parts.length > 0 ? parts[parts.length - 1] : ''
  if (!isDocumentExtension(extension)) {
    throw new Error('Choose a PDF, Word, PowerPoint, Excel, text, Markdown, CSV or ZIP file.')
  }
  if (file.size <= 0) throw new Error('The selected file is empty.')
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error('Files must be 50 MB or smaller.')
  const head = new Uint8Array(await file.slice(0, ['txt', 'md', 'csv'].includes(extension) ? TEXT_SCAN_BYTES : 16).arrayBuffer())
  const problem = signatureProblem(extension, head)
  if (problem) throw new Error(problem)
  return extension
}

/**
 * Storage takes the MIME type of an uploaded Blob from the blob itself and ignores the contentType option,
 * and browsers report '' for .md and some others. Re-tag the file so the bucket allowlist sees the right type.
 */
export function withDocumentMime(file: File, extension: DocumentExtension): Blob {
  return file.slice(0, file.size, DOCUMENT_MIME[extension])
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

/** "Software Quality Assurance", 2023, "docx" -> "software-quality-assurance-2023.docx" */
export function downloadFileName(title: string, examYear: number | null, extension: string = 'pdf'): string {
  const base = slugify(title) || 'document'
  return `${examYear ? `${base}-${examYear}` : base}.${extension}`
}

/** Fetches a one-minute download link and starts the browser download. */
export async function downloadDocument(doc: StoredDocument & { title: string; exam_year: number | null }) {
  const filename = downloadFileName(doc.title, doc.exam_year, documentTypeInfo(doc.storage_path).extension)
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
