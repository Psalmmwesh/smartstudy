import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAsyncData } from '../../../hooks/useAsyncData'
import { unwrap } from '../../../lib/db'
import {
  GEMINI_PRIVACY_NOTE,
  JOB_STATUS_LABELS,
  DIFFICULTY_LABELS,
  startAiJob,
  useQuietAction,
  warningsOf,
} from '../../../lib/aiExaminer'
import { timeAgo } from '../../../lib/format'
import { supabase } from '../../../lib/supabase'
import type { AiDifficulty, AiJobRow } from '../../../types/database'
import { Alert, Badge, Button, EmptyState, ErrorPanel, SelectField, Skeleton, TextField } from '../../ui'

const JOB_TONE = { QUEUED: 'neutral', RUNNING: 'info', SUCCEEDED: 'success', FAILED: 'warning', CANCELLED: 'neutral' } as const
const isActive = (job: AiJobRow) => job.status === 'QUEUED' || job.status === 'RUNNING'

type Props = { unitId: string; bankId: string; onJobFinished: () => void }

export default function ExtractTab({ unitId, bankId, onJobFinished }: Props) {
  const docs = useAsyncData(
    async () =>
      unwrap(
        await supabase
          .from('revision_documents')
          .select('id, title, doc_type, tags, is_published, exam_year, storage_path')
          .eq('unit_id', unitId)
          .order('created_at', { ascending: false }),
      ),
    [unitId],
  )
  const jobs = useAsyncData(
    async () =>
      unwrap(await supabase.from('ai_jobs').select('*').eq('bank_id', bankId).order('created_at', { ascending: false }).limit(10)),
    [bankId],
  )
  const starter = useQuietAction()

  const [paperId, setPaperId] = useState('')
  const [schemeId, setSchemeId] = useState('')
  const [count, setCount] = useState('5')
  const [difficulty, setDifficulty] = useState<'MIXED' | AiDifficulty>('MIXED')
  const [topics, setTopics] = useState('')
  const [basisId, setBasisId] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const activeBefore = useRef<Set<string>>(new Set())
  const jobList = jobs.data ?? []
  const anyActive = jobList.some(isActive)

  // Poll while a job is running; tell the page when one finishes so the question list refreshes.
  useEffect(() => {
    const nowActive = new Set(jobList.filter(isActive).map((job) => job.id))
    const finished = [...activeBefore.current].some((id) => !nowActive.has(id))
    activeBefore.current = nowActive
    if (finished) onJobFinished()
  }, [jobList, onJobFinished])

  const { reload: reloadJobs } = jobs
  useEffect(() => {
    if (!anyActive) return
    const timer = window.setInterval(reloadJobs, 4000)
    return () => window.clearInterval(timer)
  }, [anyActive, reloadJobs])

  // The AI reads PDFs only; other document types can be uploaded but are not offered here.
  const papers = (docs.data ?? []).filter((doc) => doc.doc_type === 'PAST_PAPER' && doc.storage_path.toLowerCase().endsWith('.pdf'))

  async function extract() {
    setFormError(null)
    if (!paperId) return setFormError('Choose the past paper to read.')
    const id = await starter.run(() =>
      startAiJob({ action: 'start-extract', bankId, paperDocumentId: paperId, ...(schemeId ? { schemeDocumentId: schemeId } : {}) }),
    )
    if (id) reloadJobs()
  }

  async function generate() {
    setFormError(null)
    const total = Number(count)
    if (!Number.isInteger(total) || total < 1 || total > 20) return setFormError('Choose 1 to 20 questions.')
    const id = await starter.run(() =>
      startAiJob({
        action: 'start-generate',
        bankId,
        count: total,
        difficulty,
        topics: topics.split(',').map((topic) => topic.trim()).filter(Boolean).slice(0, 10),
        ...(basisId ? { basisDocumentId: basisId } : {}),
      }),
    )
    if (id) reloadJobs()
  }

  if (docs.loading && !docs.data) return <Skeleton className="h-48 w-full" />
  if (docs.error) return <ErrorPanel message={docs.error} onRetry={docs.reload} />

  return (
    <div className="space-y-6">
      <Alert tone="info">{GEMINI_PRIVACY_NOTE}</Alert>
      {(formError || starter.error) && <Alert tone="error">{formError ?? starter.error}</Alert>}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-line bg-charcoal p-5">
          <h2 className="font-display text-xl font-bold">Extract from a past paper</h2>
          <p className="text-sm text-muted">
            The AI reads the paper, lists each question and sub-question with marks, topic and difficulty, and saves them for your review.
            Nothing is shown to students until you approve it.
          </p>
          <SelectField label="Past paper" value={paperId} onChange={(e) => setPaperId(e.target.value)}>
            <option value="">Choose a past paper</option>
            {papers.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title}
                {doc.exam_year ? ` (${doc.exam_year})` : ''}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Marking scheme (optional)"
            value={schemeId}
            onChange={(e) => setSchemeId(e.target.value)}
            hint={
              <>
                Upload the scheme in <Link to="/admin/documents" className="text-electric underline">Documents</Link> as a past paper tagged
                Model answer, with publishing switched off.
              </>
            }
          >
            <option value="">No marking scheme</option>
            {papers
              .filter((doc) => doc.id !== paperId)
              .map((doc) => (
                <option key={doc.id} value={doc.id} disabled={doc.is_published}>
                  {doc.title}
                  {doc.is_published ? ' (published: unpublish first)' : doc.tags.includes('MODEL_ANSWER') ? ' (model answer)' : ''}
                </option>
              ))}
          </SelectField>
          {papers.length === 0 && <p className="text-sm text-muted">This unit has no past papers yet. Upload one in Documents.</p>}
          <Button loading={starter.busy} disabled={anyActive} onClick={extract}>
            Extract questions
          </Button>
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-charcoal p-5">
          <h2 className="font-display text-xl font-bold">Generate practice questions</h2>
          <p className="text-sm text-muted">
            The AI writes new questions with model answers and marking points for this unit. It does not copy past papers.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="How many" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
            <SelectField label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'MIXED' | AiDifficulty)}>
              <option value="MIXED">A mix</option>
              {(Object.keys(DIFFICULTY_LABELS) as AiDifficulty[]).map((key) => (
                <option key={key} value={key}>
                  {DIFFICULTY_LABELS[key]}
                </option>
              ))}
            </SelectField>
          </div>
          <TextField
            label="Topics (optional)"
            value={topics}
            maxLength={500}
            placeholder="Normalisation, indexing"
            hint="Separate topics with commas."
            onChange={(e) => setTopics(e.target.value)}
          />
          <SelectField label="Base it on a document (optional)" value={basisId} onChange={(e) => setBasisId(e.target.value)}>
            <option value="">Use the unit outline only</option>
            {(docs.data ?? []).map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title}
              </option>
            ))}
          </SelectField>
          <Button loading={starter.busy} disabled={anyActive} onClick={generate}>
            Generate questions
          </Button>
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">Recent jobs</h2>
        {jobs.error ? (
          <ErrorPanel message={jobs.error} onRetry={reloadJobs} />
        ) : jobList.length === 0 ? (
          <EmptyState title="No jobs yet">Start an extraction or generation above. Progress shows here.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {jobList.map((job) => {
              const warnings = warningsOf(job.params)
              return (
                <li key={job.id} className="rounded-2xl border border-line bg-charcoal p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={JOB_TONE[job.status]}>{JOB_STATUS_LABELS[job.status]}</Badge>
                    <span className="font-medium">{job.job_type === 'EXTRACT_PAPER' ? 'Past paper extraction' : 'Question generation'}</span>
                    <span className="text-sm text-muted">{timeAgo(job.created_at)}</span>
                    {job.status === 'SUCCEEDED' && <span className="text-sm text-muted">{job.questions_created} questions added for review</span>}
                  </div>
                  {isActive(job) && <p className="mt-2 text-sm text-muted">Working on it. This can take a minute or two.</p>}
                  {job.error_message && <p className="mt-2 text-sm text-danger">{job.error_message}</p>}
                  {warnings.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                      {warnings.map((warning, index) => (
                        <li key={index}>{warning}</li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
