import { FunctionsHttpError } from '@supabase/supabase-js'
import { useRef, useState, type FormEvent } from 'react'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { ensure, friendlyMessage, unwrap } from '../../lib/db'
import { formatBytes, timeAgo, unitLabel } from '../../lib/format'
import {
  DOC_BUCKET_FOR,
  DOC_TAG_LABELS,
  DOC_TAGS,
  DOC_TYPE_LABELS,
  assertValidDocumentFile,
  DOCUMENT_ACCEPT,
  DOCUMENT_MIME,
  type DocumentExtension,
  documentTypeInfo,
  withDocumentMime,
  slugify,
} from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import type { DocTag, DocType } from '../../types/database'
import Modal from '../../components/Modal'
import { Icon } from '../../components/student/icons'
import PdfPreviewModal from '../../components/student/PdfPreviewModal'
import {
  Alert,
  Badge,
  Button,
  ConfirmButton,
  EmptyState,
  ErrorPanel,
  PageHeader,
  SelectField,
  Skeleton,
  TextAreaField,
  TextField,
  Toggle,
} from '../../components/ui'

async function loadDocuments() {
  const [units, documents] = await Promise.all([
    supabase
      .from('units')
      .select('id, code, title')
      .order('code')
      .then(unwrap),

    supabase
      .from('revision_documents')
      .select(
        'id, unit_id, title, description, doc_type, bucket, storage_path, file_size_bytes, exam_year, tags, is_published, created_at'
      )
      .order('created_at', { ascending: false })
      .then(unwrap),
  ])

  return { units, documents }
}

type DocumentItem = Awaited<
  ReturnType<typeof loadDocuments>
>['documents'][number]

type Draft = {
  id: string | null
  docType: DocType
  unitId: string
  title: string
  year: string
  description: string
  tags: DocTag[]
  published: boolean
  file: File | null
}

type ValidationResponse = {
  ok: boolean
  valid?: boolean
  bucket: string
  path: string
  error?: string
}

const THIS_YEAR = new Date().getFullYear()

export default function AdminDocumentsPage() {
  const { data, error, loading, reload } = useAsyncData(
    loadDocuments,
    []
  )

  const actions = useAdminActions()
  const fileRef = useRef<HTMLInputElement>(null)

  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<'' | DocType>('')
  const [unitFilter, setUnitFilter] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<DocumentItem | null>(null)

  const search = useDebouncedValue(
    query.trim().toLowerCase(),
    200
  )

  const unitById = new Map(
    (data?.units ?? []).map((unit) => [unit.id, unit])
  )

  const visible = (data?.documents ?? []).filter((doc) => {
    if (typeFilter && doc.doc_type !== typeFilter) return false
    if (unitFilter && doc.unit_id !== unitFilter) return false
    if (!search) return true

    return `${doc.title} ${doc.exam_year ?? ''} ${
      unitById.get(doc.unit_id)?.code ?? ''
    }`
      .toLowerCase()
      .includes(search)
  })

  function openNew() {
    setErrors({})
    actions.clearError()

    setDraft({
      id: null,
      docType: 'PAST_PAPER',
      unitId: unitFilter,
      title: '',
      year: '',
      description: '',
      tags: [],
      published: true,
      file: null,
    })
  }

  function openEdit(doc: DocumentItem) {
    setErrors({})
    actions.clearError()

    setDraft({
      id: doc.id,
      docType: doc.doc_type,
      unitId: doc.unit_id,
      title: doc.title,
      year: doc.exam_year ? String(doc.exam_year) : '',
      description: doc.description ?? '',
      tags: doc.tags,
      published: doc.is_published,
      file: null,
    })
  }

  function closeEditor() {
    setDraft(null)
    setErrors({})
    actions.clearError()

    if (fileRef.current) {
      fileRef.current.value = ''
    }
  }

  async function chooseFile(file: File | undefined) {
    if (!draft || !file) return

    const found = { ...errors }
    delete found.file

    try {
      await assertValidDocumentFile(file)
    } catch (cause) {
      found.file =
        cause instanceof Error
          ? cause.message
          : 'Choose a valid document file.'

      setErrors(found)
      setDraft((current) =>
        current ? { ...current, file: null } : current
      )

      if (fileRef.current) {
        fileRef.current.value = ''
      }

      return
    }

    setErrors(found)

    setDraft((current) =>
      current
        ? {
            ...current,
            file,
            title:
              current.title ||
              file.name
                .replace(/\.[a-z0-9]{1,5}$/i, '')
                .replace(/[_-]+/g, ' ')
                .trim(),
          }
        : current
    )
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft) return

    const found: Record<string, string> = {}

    if (!draft.unitId) {
      found.unit = 'Choose the unit this document belongs to.'
    }

    if (!draft.title.trim()) {
      found.title = 'Enter a title.'
    }

    let year: number | null = null

    if (draft.year.trim()) {
      year = Number(draft.year)

      if (!Number.isInteger(year) || year < 1990 || year > 2100) {
        found.year = 'Enter a year from 1990 to 2100.'
      }
    } else if (draft.docType === 'PAST_PAPER') {
      found.year = 'Enter the exam year.'
    }

    if (!draft.id && !draft.file) {
      found.file = 'Choose a file to upload.'
    }

    setErrors(found)

    if (Object.keys(found).length > 0) return

    const common = {
      unit_id: draft.unitId,
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      exam_year: year,
      tags: draft.tags,
      is_published: draft.published,
    }

    const label = `${
      unitById.get(draft.unitId)?.code ?? ''
    } ${common.title}`.trim()

    // Update an existing document.
    if (draft.id) {
      const id = draft.id

      const done = await actions.run(
        async () =>
          ensure(
            await supabase
              .from('revision_documents')
              .update(common)
              .eq('id', id)
          ),
        () => ({
          action: 'Updated document',
          entityType: 'document',
          entityId: id,
          details: { label },
        })
      )

      if (done !== null) {
        closeEditor()
        reload()
      }

      return
    }

    // Validate the selected file before uploading.
    const file = draft.file!
    let extension: DocumentExtension

    try {
      extension = await assertValidDocumentFile(file)
    } catch (cause) {
      setErrors({
        file:
          cause instanceof Error
            ? cause.message
            : 'Choose a valid document file.',
      })

      return
    }

    const bucket = DOC_BUCKET_FOR[draft.docType]

    const path = `${draft.unitId}/${Date.now()}-${
      slugify(common.title) || 'document'
    }.${extension}`

    const docType = draft.docType

    const created = await actions.run(
      async () => {
        // Upload to Supabase Storage, keeping the real extension and MIME type.
        const upload = await supabase.storage
          .from(bucket)
          .upload(path, withDocumentMime(file, extension), {
            contentType: DOCUMENT_MIME[extension],
            upsert: false,
          })

        if (upload.error) {
          throw new Error(
            `Upload failed: ${upload.error.message}`
          )
        }

        // The Edge Function returns { ok, valid, bucket, path }.
        const { data: verified, error: verifyError } =
          await supabase.functions.invoke<ValidationResponse>(
            'admin-document-upload',
            {
              body: { bucket, path },
            }
          )

        if (
          verifyError ||
          !verified?.ok ||
          verified.valid === false ||
          verified.path !== path ||
          verified.bucket !== bucket
        ) {
          await supabase.storage.from(bucket).remove([path])

          let reason = verified?.error
          if (!reason && verifyError instanceof FunctionsHttpError) {
            try {
              reason = ((await verifyError.context.json()) as { error?: string }).error
            } catch {
              // Keep the generic message below.
            }
          }

          throw new Error(
            reason ||
              'The secure validation service could not verify the file. Please try again.'
          )
        }

        // Save document metadata after successful validation.
        const result = await supabase
          .from('revision_documents')
          .insert({
            ...common,
            doc_type: docType,
            bucket,
            storage_path: path,
            file_size_bytes: file.size,
          })
          .select('id')
          .single()

        if (result.error || !result.data) {
          // Remove the uploaded file if saving the row fails.
          await supabase.storage.from(bucket).remove([path])

          throw new Error(
            result.error
              ? friendlyMessage(result.error)
              : 'The document could not be saved.'
          )
        }

        return result.data.id
      },
      (id) => ({
        action:
          docType === 'PAST_PAPER'
            ? 'Uploaded past paper'
            : 'Uploaded revision notes',
        entityType: 'document',
        entityId: id,
        details: {
          label,
          published: draft.published,
        },
      })
    )

    if (created) {
      closeEditor()
      reload()
    }
  }

  async function togglePublished(doc: DocumentItem) {
    const next = !doc.is_published

    const done = await actions.run(
      async () =>
        ensure(
          await supabase
            .from('revision_documents')
            .update({ is_published: next })
            .eq('id', doc.id)
        ),
      () => ({
        action: next
          ? 'Published document'
          : 'Unpublished document',
        entityType: 'document',
        entityId: doc.id,
        details: { label: doc.title },
      })
    )

    if (done !== null) reload()
  }

  async function remove(doc: DocumentItem) {
    const done = await actions.run(
      async () => {
        const removed = await supabase.storage
          .from(doc.bucket)
          .remove([doc.storage_path])

        if (removed.error) {
          throw new Error(
            'The file could not be deleted from storage. Nothing was changed.'
          )
        }

        ensure(
          await supabase
            .from('revision_documents')
            .delete()
            .eq('id', doc.id)
        )
      },
      () => ({
        action: 'Deleted document',
        entityType: 'document',
        entityId: doc.id,
        details: { label: doc.title },
      })
    )

    if (done !== null) reload()
  }

  function toggleTag(tag: DocTag) {
    if (!draft) return

    setDraft({
      ...draft,
      tags: draft.tags.includes(tag)
        ? draft.tags.filter((item) => item !== tag)
        : [...draft.tags, tag],
    })
  }

  return (
    <div>
      <PageHeader
        title="Documents"
        description="Upload past papers and revision notes (PDF, Word, PowerPoint, Excel, text, CSV or ZIP) up to 50 MB. Students only see published documents."
        actions={
          <Button
            onClick={openNew}
            disabled={(data?.units.length ?? 0) === 0}
          >
            <Icon name="plus" className="size-4" />
            Upload document
          </Button>
        }
      />

      {actions.error && !draft && (
        <Alert tone="error" className="mb-4">
          {actions.error}
        </Alert>
      )}

      {error ? (
        <ErrorPanel message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <>
          {data && data.units.length === 0 && (
            <EmptyState title="Create a unit first">
              Documents are attached to a unit. Add one under Units and episodes.
            </EmptyState>
          )}

          {data && data.units.length > 0 && (
            <>
              <div className="mb-6 grid gap-4 rounded-2xl border border-line bg-charcoal p-5 sm:grid-cols-3">
                <TextField
                  label="Search"
                  type="search"
                  placeholder="Title, year or unit code"
                  value={query}
                  onChange={(event) =>
                    setQuery(event.target.value)
                  }
                />

                <SelectField
                  label="Type"
                  value={typeFilter}
                  onChange={(event) =>
                    setTypeFilter(event.target.value as '' | DocType)
                  }
                >
                  <option value="">All types</option>
                  <option value="PAST_PAPER">
                    {DOC_TYPE_LABELS.PAST_PAPER}s
                  </option>
                  <option value="REVISION_NOTES">
                    {DOC_TYPE_LABELS.REVISION_NOTES}
                  </option>
                </SelectField>

                <SelectField
                  label="Unit"
                  value={unitFilter}
                  onChange={(event) =>
                    setUnitFilter(event.target.value)
                  }
                >
                  <option value="">All units</option>

                  {data.units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unitLabel(unit.code, unit.title)}
                    </option>
                  ))}
                </SelectField>
              </div>

              {visible.length === 0 ? (
                <EmptyState
                  title={
                    data.documents.length === 0
                      ? 'No documents yet'
                      : 'No documents match'
                  }
                >
                  {data.documents.length === 0
                    ? 'Upload the first document for students.'
                    : 'Try a different search or filter.'}
                </EmptyState>
              ) : (
                <ul className="space-y-3">
                  {visible.map((doc) => {
                    const unit = unitById.get(doc.unit_id)

                    return (
                      <li
                        key={doc.id}
                        className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-5"
                      >
                        <div className="min-w-0 flex-1 basis-64">
                          <div className="flex flex-wrap items-center gap-2">
                            {unit && (
                              <span className="rounded-md bg-navy px-2 py-0.5 text-xs font-semibold text-electric">
                                {unit.code}
                              </span>
                            )}

                            <Badge>
                              {DOC_TYPE_LABELS[doc.doc_type]}
                            </Badge>

                            <Badge tone="neutral">
                              {documentTypeInfo(doc.storage_path).label}
                            </Badge>

                            {doc.exam_year && (
                              <Badge tone="info">
                                {doc.exam_year}
                              </Badge>
                            )}

                            {doc.tags.map((tag) => (
                              <Badge key={tag} tone="warning">
                                {DOC_TAG_LABELS[tag]}
                              </Badge>
                            ))}
                          </div>

                          <p className="mt-2 font-display text-lg font-bold leading-snug tracking-tight">
                            {doc.title}
                          </p>

                          <p className="text-xs text-muted">
                            {doc.file_size_bytes
                              ? `${formatBytes(doc.file_size_bytes)}. `
                              : ''}
                            Uploaded {timeAgo(doc.created_at)}
                          </p>
                        </div>

                        <Badge
                          tone={
                            doc.is_published ? 'success' : 'neutral'
                          }
                        >
                          {doc.is_published ? 'Published' : 'Draft'}
                        </Badge>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="secondary"
                            className="!px-3 !py-1.5"
                            onClick={() => setPreview(doc)}
                          >
                            <Icon name="eye" className="size-4" />
                            Preview
                          </Button>

                          <Button
                            variant="secondary"
                            className="!px-3 !py-1.5"
                            disabled={actions.busy}
                            onClick={() => void togglePublished(doc)}
                          >
                            {doc.is_published
                              ? 'Unpublish'
                              : 'Publish'}
                          </Button>

                          <Button
                            variant="secondary"
                            className="!px-3 !py-1.5"
                            onClick={() => openEdit(doc)}
                          >
                            <Icon name="edit" className="size-4" />
                            Edit
                          </Button>

                          <ConfirmButton
                            disabled={actions.busy}
                            confirmLabel="Delete file"
                            onConfirm={() => void remove(doc)}
                          >
                            Delete
                          </ConfirmButton>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
        </>
      )}

      {draft && data && (
        <Modal
          title={draft.id ? 'Edit document details' : 'Upload document'}
          onClose={closeEditor}
        >
          <form
            onSubmit={(event) => void save(event)}
            noValidate
            className="space-y-4 p-5"
          >
            {actions.error && (
              <Alert tone="error">{actions.error}</Alert>
            )}

            <SelectField
              label="Document type"
              value={draft.docType}
              disabled={draft.id !== null}
              hint={
                draft.id
                  ? 'The type cannot change after upload.'
                  : `Saved to the ${DOC_BUCKET_FOR[draft.docType]} bucket.`
              }
              onChange={(event) =>
                setDraft({
                  ...draft,
                  docType: event.target.value as DocType,
                })
              }
            >
              <option value="PAST_PAPER">
                {DOC_TYPE_LABELS.PAST_PAPER}
              </option>
              <option value="REVISION_NOTES">
                {DOC_TYPE_LABELS.REVISION_NOTES}
              </option>
            </SelectField>

            <SelectField
              label="Unit"
              value={draft.unitId}
              error={errors.unit}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  unitId: event.target.value,
                })
              }
            >
              <option value="">Choose a unit</option>

              {data.units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unitLabel(unit.code, unit.title)}
                </option>
              ))}
            </SelectField>

            {!draft.id && (
              <div>
                <label
                  htmlFor="document-file"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Document file
                </label>

                <input
                  ref={fileRef}
                  id="document-file"
                  type="file"
                  accept={DOCUMENT_ACCEPT}
                  onChange={(event) =>
                    void chooseFile(event.target.files?.[0])
                  }
                  className="block w-full rounded-xl border border-line bg-navy px-4 py-3 text-sm text-ink file:mr-4 file:rounded-lg file:border-0 file:bg-raised file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink"
                />

                {errors.file ? (
                  <p className="mt-1.5 text-sm text-danger">
                    {errors.file}
                  </p>
                ) : draft.file ? (
                  <p className="mt-1.5 text-sm text-muted">
                    {draft.file.name}, {formatBytes(draft.file.size)}
                  </p>
                ) : (
                  <p className="mt-1.5 text-sm text-muted">
                    PDF, Word, PowerPoint, Excel, TXT, MD, CSV or ZIP, up to 50 MB.
                  </p>
                )}
              </div>
            )}

            <TextField
              label="Title"
              value={draft.title}
              error={errors.title}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  title: event.target.value,
                })
              }
            />

            <TextField
              label={
                draft.docType === 'PAST_PAPER'
                  ? 'Exam year'
                  : 'Exam year (optional)'
              }
              inputMode="numeric"
              placeholder={String(THIS_YEAR)}
              value={draft.year}
              error={errors.year}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  year: event.target.value,
                })
              }
            />

            <TextAreaField
              label="Description (optional)"
              value={draft.description}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  description: event.target.value,
                })
              }
            />

            <fieldset>
              <legend className="mb-1.5 block text-sm font-medium text-ink">
                Labels (optional)
              </legend>

              <div className="flex flex-wrap gap-3">
                {DOC_TAGS.map((tag) => (
                  <label
                    key={tag}
                    className="inline-flex items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={draft.tags.includes(tag)}
                      onChange={() => toggleTag(tag)}
                      className="size-4 accent-[var(--color-electric)]"
                    />
                    {DOC_TAG_LABELS[tag]}
                  </label>
                ))}
              </div>
            </fieldset>

            <Toggle
              label="Published"
              description="Students can open published documents straight away."
              checked={draft.published}
              onChange={(published) =>
                setDraft({ ...draft, published })
              }
            />

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="ghost"
                onClick={closeEditor}
                disabled={actions.busy}
              >
                Cancel
              </Button>

              <Button type="submit" loading={actions.busy}>
                {draft.id ? 'Save changes' : 'Upload document'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {preview && (
        <PdfPreviewModal
          document={preview}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}