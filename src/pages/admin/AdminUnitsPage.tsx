import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAdminActions } from '../../hooks/useAdminActions'
import { useAsyncData } from '../../hooks/useAsyncData'
import { ensure, unwrap } from '../../lib/db'
import { thumbnailUrl } from '../../lib/storage'
import { supabase } from '../../lib/supabase'
import Modal from '../../components/Modal'
import UnitForm from '../../components/admin/UnitForm'
import { Alert, Badge, Button, EmptyState, ErrorPanel, PageHeader, Skeleton } from '../../components/ui'

async function loadBuilder() {
  const [universities,courses,units]=await Promise.all([
    supabase.from('universities').select('id,name,short_name').order('name').then(unwrap),
    supabase.from('courses').select('id,university_id,code,name').order('code').then(unwrap),
    supabase.from('units').select('id,university_id,course_id,code,title,description,year_of_study,semester,position,is_published,thumbnail_path,episodes(count)').order('position').then(unwrap),
  ])
  return {universities,courses,units}
}
/** A whole number inside the allowed range, as text, or '' when the value is missing or invalid. */
function boundedParam(value: string | null, max: number): string {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= max ? String(n) : ''
}

export default function AdminUnitsPage() {
  const navigate=useNavigate()
  // The catalogue launcher opens this page with ?university=&course=&year=&semester=.
  const [params]=useSearchParams()
  const {data,error,loading,reload}=useAsyncData(loadBuilder,[])
  const actions=useAdminActions()
  const [universityId,setUniversityId]=useState(params.get('university')??'')
  const [courseId,setCourseId]=useState(params.get('course')??'')
  const [year,setYear]=useState(boundedParam(params.get('year'),4))
  const [semester,setSemester]=useState(boundedParam(params.get('semester'),2))
  const [query,setQuery]=useState('')
  const [creating,setCreating]=useState(false)
  const courses=useMemo(()=>(data?.courses??[]).filter(c=>c.university_id===universityId),[data,universityId])
  const selectedCourse=courses.find(c=>c.id===courseId)
  const selectedUni=data?.universities.find(u=>u.id===universityId)
  const ready=Boolean(universityId&&courseId&&year&&semester&&selectedCourse)
  const visible=(data?.units??[]).filter(u=>ready&&u.university_id===universityId&&u.course_id===courseId&&u.year_of_study===Number(year)&&u.semester===Number(semester)&&`${u.code} ${u.title}`.toLowerCase().includes(query.toLowerCase()))
  async function toggle(unit:NonNullable<typeof data>['units'][number]) {
    const next=!unit.is_published
    const done=await actions.run(async()=>ensure(await supabase.from('units').update({is_published:next}).eq('id',unit.id)),()=>({action:next?'Published unit':'Unpublished unit',entityType:'unit',entityId:unit.id,details:{label:unit.code}}))
    if(done!==null) reload()
  }
  async function remove(unit:NonNullable<typeof data>['units'][number]) {
    const done=await actions.run(async()=>ensure(await supabase.from('units').delete().eq('id',unit.id)),()=>({action:'Deleted unit',entityType:'unit',entityId:unit.id,details:{label:unit.code}}))
    if(done!==null) reload()
  }
  return <div>
    <PageHeader title="Modular unit builder" description="Select the exact university, course, year and semester before viewing or editing units." actions={<Button disabled={!ready} onClick={()=>setCreating(true)}>Add unit to this module</Button>}/>
    {actions.error&&<Alert tone="error" className="mb-4">{actions.error}</Alert>}
    {error&&<ErrorPanel message={error} onRetry={reload}/>}
    {loading&&!data&&<Skeleton className="h-40"/>}
    {data&&<>
      <section className="mb-6 grid gap-3 rounded-2xl border border-line bg-charcoal p-5 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm">1. University<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={universityId} onChange={e=>{setUniversityId(e.target.value);setCourseId('');setYear('');setSemester('')}}><option value="">Select university</option>{data.universities.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label className="text-sm">2. Course<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={courseId} disabled={!universityId} onChange={e=>{setCourseId(e.target.value);setYear('');setSemester('')}}><option value="">Select course</option>{courses.map(c=><option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}</select></label>
        <label className="text-sm">3. Year<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={year} disabled={!courseId} onChange={e=>setYear(e.target.value)}><option value="">Select year</option>{[1,2,3,4].map(n=><option key={n} value={n}>Year {n}</option>)}</select></label>
        <label className="text-sm">4. Semester<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={semester} disabled={!year} onChange={e=>setSemester(e.target.value)}><option value="">Select semester</option>{[1,2].map(n=><option key={n} value={n}>Semester {n}</option>)}</select></label>
      </section>
      {ready&&<div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="font-display text-lg font-bold">{selectedUni?.name} • {selectedCourse?.name} • Year {year} — Semester {semester}</p><p className="text-sm text-muted">{visible.length} units in this module</p></div><input className="rounded-xl border border-line bg-charcoal px-3 py-2" placeholder="Search this module" value={query} onChange={e=>setQuery(e.target.value)}/></div>}
      {!ready?<EmptyState title="Select a module first">Unit lists and content management stay hidden until all four module levels are selected.</EmptyState>:visible.length===0?<EmptyState title="No units in this module">Add the first unit to this exact module.</EmptyState>:<ul className="space-y-3">{visible.map(unit=><li key={unit.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-charcoal p-4">{unit.thumbnail_path?<img src={thumbnailUrl(unit.thumbnail_path)??''} alt="" className="h-14 w-24 rounded-lg object-cover"/>:<div className="h-14 w-24 rounded-lg bg-navy"/>}<div className="min-w-0 flex-1"><Link to={`/admin/units/${unit.id}`} className="font-semibold hover:underline">{unit.code} — {unit.title}</Link><p className="text-sm text-muted">{unit.episodes[0]?.count??0} episodes</p></div><Badge tone={unit.is_published?'success':'neutral'}>{unit.is_published?'Published':'Draft'}</Badge><Button variant="secondary" onClick={()=>void toggle(unit)}>{unit.is_published?'Unpublish':'Publish'}</Button><Link to={`/admin/units/${unit.id}`} className="rounded-xl border border-line px-3 py-2 text-sm">Manage content</Link><Button variant="secondary" onClick={()=>{if(confirm(`Delete ${unit.code} and its content?`))void remove(unit)}}>Delete</Button></li>)}</ul>}
      {creating&&ready&&<Modal title="Add unit to selected module" onClose={()=>setCreating(false)}><div className="p-5"><UnitForm module={{universityId,courseId,year:Number(year),semester:Number(semester)}} onCancel={()=>setCreating(false)} onSaved={id=>navigate(`/admin/units/${id}`)}/></div></Modal>}
    </>}
  </div>
}
