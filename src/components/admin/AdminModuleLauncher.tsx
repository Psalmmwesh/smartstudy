import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { unwrap } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { EmptyState } from '../ui'

export default function AdminModuleLauncher(){
  const [universities,setUniversities]=useState<{id:string;name:string}[]>([])
  const [courses,setCourses]=useState<{id:string;university_id:string;code:string;name:string}[]>([])
  const [universityId,setUniversityId]=useState('')
  const [courseId,setCourseId]=useState('')
  const [year,setYear]=useState('1')
  const [semester,setSemester]=useState('1')
  useEffect(()=>{let live=true;Promise.all([supabase.from('universities').select('id,name').order('name').then(unwrap),supabase.from('courses').select('id,university_id,code,name').order('code').then(unwrap)]).then(([u,c])=>{if(live){setUniversities(u);setCourses(c)}});return()=>{live=false}},[])
  const available=courses.filter(c=>c.university_id===universityId)
  const ready=Boolean(universityId&&courseId&&available.some(c=>c.id===courseId))
  return <section className="my-6 rounded-2xl border border-line bg-charcoal p-5"><h2 className="font-display text-xl font-bold">Open a unit module</h2><p className="mt-1 text-sm text-muted">Choose the full hierarchy before managing units or their episodes.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    <label className="text-sm">University<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={universityId} onChange={e=>{setUniversityId(e.target.value);setCourseId('')}}><option value="">Select</option>{universities.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    <label className="text-sm">Course<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={courseId} disabled={!universityId} onChange={e=>setCourseId(e.target.value)}><option value="">Select</option>{available.map(c=><option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}</select></label>
    <label className="text-sm">Year<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={year} onChange={e=>setYear(e.target.value)}>{[1,2,3,4].map(n=><option key={n} value={n}>Year {n}</option>)}</select></label>
    <label className="text-sm">Semester<select className="mt-1 w-full rounded-xl border border-line bg-navy p-3" value={semester} onChange={e=>setSemester(e.target.value)}>{[1,2].map(n=><option key={n} value={n}>Semester {n}</option>)}</select></label>
  </div>{ready?<Link to="/admin/units" className="mt-4 inline-flex rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white">Continue to module builder</Link>:<p className="mt-3 text-sm text-muted">Select a university and one of its courses to continue.</p>}</section>
}
