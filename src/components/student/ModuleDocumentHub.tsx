import { useMemo, useState } from 'react'
import { useActiveModule, moduleIsComplete } from '../../context/ModuleContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { unwrap } from '../../lib/db'
import { formatBytes, timeAgo, unitLabel } from '../../lib/format'
import { downloadDocument } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import type { DocType } from '../../types/database'
import ModuleSwitcher from './ModuleSwitcher'
import { Alert, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../ui'

type Doc = { id:string; title:string; description:string|null; doc_type:DocType; bucket:'revision-docs'|'past-papers'; storage_path:string; file_size_bytes:number|null; exam_year:number|null; created_at:string; unit_id:string; units:{id:string;code:string;title:string;course_id:string;year_of_study:number;semester:number}|null }

async function loadDocs(type:DocType) {
  return unwrap(await supabase.from('revision_documents')
    .select('id,title,description,doc_type,bucket,storage_path,file_size_bytes,exam_year,created_at,unit_id,units!inner(id,code,title,course_id,year_of_study,semester)')
    .eq('doc_type',type).eq('is_published',true).order('exam_year',{ascending:false,nullsFirst:false}).order('title').limit(1000))
}

export default function ModuleDocumentHub({ mode }: { mode: DocType }) {
  const module = useActiveModule()
  const complete = moduleIsComplete(module.selection)
  const {data,error,loading,reload} = useAsyncData(()=>loadDocs(mode),[mode])
  const [query,setQuery] = useState('')
  const [busy,setBusy] = useState<string|null>(null)
  const [downloadError,setDownloadError] = useState('')
  const title = mode==='PAST_PAPER'?'Past papers':'Revision materials'
  const visible = useMemo(()=> (data??[]).filter((doc:Doc)=>{
    if(!complete || !doc.units) return false
    if(doc.units.course_id!==module.selection.courseId || doc.units.year_of_study!==module.selection.year || doc.units.semester!==module.selection.semester) return false
    const q=query.trim().toLowerCase()
    return !q || `${doc.title} ${doc.units.code} ${doc.units.title} ${doc.exam_year??''}`.toLowerCase().includes(q)
  }),[data,complete,module.selection,query])
  async function download(doc:Doc) {
    setBusy(doc.id); setDownloadError('')
    try { await downloadDocument(doc as never) } catch(e) { setDownloadError(e instanceof Error?e.message:'Download failed.') }
    finally { setBusy(null) }
  }
  return <div>
    <PageHeader title={title} description={`${title} belonging to the selected university, course, year and semester only.`}/>
    <ModuleSwitcher/>
    <input className="mb-5 w-full rounded-xl border border-line bg-charcoal px-4 py-3 text-sm" placeholder="Search title, unit or exam year" value={query} onChange={e=>setQuery(e.target.value)}/>
    {error && <ErrorPanel message={error} onRetry={reload}/>}
    {loading && !data && <Skeleton className="h-24"/>}
    {downloadError && <Alert tone="error" className="mb-4">{downloadError}</Alert>}
    {!complete && <EmptyState title="Select your module">Choose a university and course to view matching materials.</EmptyState>}
    {complete && visible.length===0 && <EmptyState title={`No ${title.toLowerCase()} in this module`}>Materials are shown only when they belong to the active year and semester.</EmptyState>}
    {visible.length>0 && <ul className="space-y-3">{visible.map(doc=><li key={doc.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-5">
      <div className="min-w-0 flex-1"><p className="font-semibold">{doc.title}</p><p className="mt-1 text-sm text-muted">{doc.units?unitLabel(doc.units.code,doc.units.title):''} · {doc.exam_year??'No exam year'} · {doc.file_size_bytes?formatBytes(doc.file_size_bytes):''}</p>{doc.description&&<p className="mt-1 text-sm text-muted">{doc.description}</p>}<p className="mt-1 text-xs text-muted">Added {timeAgo(doc.created_at)}</p></div>
      <button type="button" disabled={busy===doc.id} onClick={()=>void download(doc)} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-raised disabled:opacity-50">{busy===doc.id?'Preparing…':'Download PDF'}</button>
    </li>)}</ul>}
  </div>
}
