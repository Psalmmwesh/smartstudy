import { useCallback, useState } from 'react'
import ExamsTab from '../../components/admin/ai/ExamsTab'
import ExtractTab from '../../components/admin/ai/ExtractTab'
import ModulePicker, { emptyPick, type ModulePick } from '../../components/admin/ai/ModulePicker'
import QuestionsTab from '../../components/admin/ai/QuestionsTab'
import ReviewsTab from '../../components/admin/ai/ReviewsTab'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { unwrap } from '../../lib/db'
import { useAuth } from '../../context/AuthContext'
import { unitLabel } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { Alert, Button, EmptyState, ErrorPanel, PageHeader, SelectField, Skeleton } from '../../components/ui'

type Tab = 'questions' | 'extract' | 'exams' | 'reviews'
const TABS: { id: Tab; label: string }[] = [
  { id: 'questions', label: 'Questions' },
  { id: 'extract', label: 'Extract and generate' },
  { id: 'exams', label: 'Exams' },
  { id: 'reviews', label: 'Attempts and reviews' },
]

export default function AdminAiExaminerPage() {
  const { user } = useAuth()
  const actions = useAdminActions()
  const [pick, setPick] = useState<ModulePick>(emptyPick)
  const [bankId, setBankId] = useState('')
  const [tab, setTab] = useState<Tab>('questions')
  const [version, setVersion] = useState(0)

  const unit = useAsyncData(async () => {
    if (!pick.unitId) return null
    const result = await supabase.from('units').select('id, code, title').eq('id', pick.unitId).single()
    if (result.error) throw new Error(result.error.message)
    return result.data
  }, [pick.unitId])
  const banks = useAsyncData(
    async () =>
      pick.unitId
        ? unwrap(await supabase.from('ai_question_banks').select('*').eq('unit_id', pick.unitId).eq('status', 'ACTIVE').order('created_at'))
        : [],
    [pick.unitId],
  )

  const bankList = banks.data ?? []
  const activeBank = bankList.find((bank) => bank.id === bankId) ?? bankList[0] ?? null
  const onJobFinished = useCallback(() => setVersion((value) => value + 1), [])

  async function createBank() {
    if (!unit.data) return
    const target = unit.data
    const created = await actions.run(
      async () => {
        const result = await supabase
          .from('ai_question_banks')
          .insert({ unit_id: target.id, title: `${target.code} question bank`, created_by: user?.id ?? null })
          .select('id')
          .single()
        if (result.error) throw new Error(result.error.message)
        return result.data
      },
      (row) => ({ action: 'ai_bank_created', entityType: 'ai_question_bank', entityId: row.id, details: { unit_id: target.id } }),
    )
    if (created) {
      setBankId(created.id)
      banks.reload()
    }
  }

  return (
    <div>
      <PageHeader
        title="AI Examiner"
        description="Build a question bank for one unit from past papers or AI-written questions, review every question, then publish timed practice exams."
      />
      <ModulePicker
        value={pick}
        onChange={(next) => {
          setPick(next)
          setBankId('')
        }}
      />

      <div className="mt-6">
        {!pick.unitId ? (
          <EmptyState title="Choose a unit to begin">
            Everything in the AI Examiner belongs to one unit, in one semester of one year of one course.
          </EmptyState>
        ) : unit.loading || banks.loading ? (
          <Skeleton className="h-48 w-full" />
        ) : unit.error || banks.error ? (
          <ErrorPanel message={unit.error ?? banks.error ?? ''} onRetry={() => (unit.error ? unit.reload() : banks.reload())} />
        ) : !activeBank ? (
          <EmptyState
            title="This unit has no question bank yet"
            action={
              <Button loading={actions.busy} onClick={createBank}>
                Create question bank
              </Button>
            }
          >
            A question bank holds the questions, answer keys and exams for {unit.data ? unitLabel(unit.data.code, unit.data.title) : 'this unit'}.
          </EmptyState>
        ) : (
          <div className="space-y-5">
            {actions.error && <Alert tone="error">{actions.error}</Alert>}
            {bankList.length > 1 && (
              <SelectField label="Question bank" value={activeBank.id} onChange={(e) => setBankId(e.target.value)} className="max-w-sm">
                {bankList.map((bank) => (
                  <option key={bank.id} value={bank.id}>
                    {bank.title}
                  </option>
                ))}
              </SelectField>
            )}
            <div role="tablist" aria-label="AI Examiner sections" className="flex gap-1 overflow-x-auto border-b border-line">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  role="tab"
                  type="button"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                    tab === item.id ? 'border-electric text-ink' : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div role="tabpanel">
              {tab === 'questions' && <QuestionsTab unitId={pick.unitId} bankId={activeBank.id} version={version} />}
              {tab === 'extract' && <ExtractTab unitId={pick.unitId} bankId={activeBank.id} onJobFinished={onJobFinished} />}
              {tab === 'exams' && <ExamsTab unitId={pick.unitId} bankId={activeBank.id} />}
              {tab === 'reviews' && <ReviewsTab unitId={pick.unitId} bankId={activeBank.id} />}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
