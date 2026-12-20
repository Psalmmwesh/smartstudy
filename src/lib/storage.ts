import type { DocBucket, DocTag, DocType } from '../types/database'
import { supabase } from './supabase'

export const THUMBNAIL_BUCKET = 'thumbnails'
export const MAX_PDF_BYTES = 50 * 1024 * 1024
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024
export const MAX_SIGNED_URL_SECONDS = 10 * 60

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
