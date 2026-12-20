import { useState, type FormEvent } from 'react'
import { useAdminActions } from '../../hooks/useAdminActions'
import { ensure } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { Alert, Button, TextAreaField, TextField, Toggle } from '../ui'
import ImageUploadField, { deleteThumbnail } from './ImageUploadField'

type ModuleTarget={universityId:string;courseId:string;year:number;semester:number}
type Props={module:ModuleTarget;onSaved:(id:string)=>void;onCancel:()=>void}
export default function UnitForm({module,onSaved,onCancel}:Props) {
  const actions=useAdminActions()
  const [code,setCode]=useState('')
  const [title,setTitle]=useState('')
  const [description,setDescription]=useState('')
  const [position,setPosition]=useState('0')
  const [published,setPublished]=useState(false)
  const [thumbnail,setThumbnail]=useState<string|null>(null)
  const [errors,setErrors]=useState<Record<string,string>>({})
  async function cancel(){if(thumbnail)await deleteThumbnail(thumbnail);onCancel()}
  async function submit(event:FormEvent){
    event.preventDefault()
    const found:Record<string,string>={}
    if(!code.trim())found.code='Enter a unit code.'
    if(!title.trim())found.title='Enter a unit title.'
    const order=Number(position)
    if(!Number.isInteger(order)||order<0)found.position='Enter a whole number of 0 or higher.'
    setErrors(found);if(Object.keys(found).length)return
    const values={university_id:module.universityId,course_id:module.courseId,year_of_study:module.year,semester:module.semester,code:code.trim(),title:title.trim(),description:description.trim()||null,position:order,is_published:published,thumbnail_path:thumbnail}
    const id=await actions.run(async()=>{const result=await supabase.from('units').insert(values as never).select('id').single();ensure(result);return result.data!.id},id=>({action:'Created unit',entityType:'unit',entityId:id,details:{label:`${values.code} ${values.title}`,university_id:module.universityId,course_id:module.courseId,year:module.year,semester:module.semester}}))
    if(id)onSaved(id)
  }
  return <form onSubmit={e=>void submit(e)} noValidate className="space-y-4">
    <div className="rounded-xl border border-electric/30 bg-electric/5 p-4 text-sm"><p className="font-semibold">Locked module assignment</p><p className="mt-1 text-muted">University ID: {module.universityId}</p><p className="text-muted">Course ID: {module.courseId}</p><p className="text-muted">Year {module.year} — Semester {module.semester}</p></div>
    {actions.error&&<Alert tone="error">{actions.error}</Alert>}
    <div className="grid gap-4 sm:grid-cols-2"><TextField label="Unit code" value={code} error={errors.code} onChange={e=>setCode(e.target.value)} placeholder="SPE 2301"/><TextField label="Unit title" value={title} error={errors.title} onChange={e=>setTitle(e.target.value)}/></div>
    <TextAreaField label="Description (optional)" value={description} onChange={e=>setDescription(e.target.value)}/>
    <TextField label="List position" value={position} error={errors.position} onChange={e=>setPosition(e.target.value)}/>
    <ImageUploadField label="Unit thumbnail" folder="units" value={thumbnail} onChange={setThumbnail} disabled={actions.busy}/>
    <Toggle label="Published" description="Students only see published units." checked={published} onChange={setPublished}/>
    <div className="flex justify-end gap-3"><Button variant="ghost" onClick={()=>void cancel()}>Cancel</Button><Button type="submit" loading={actions.busy}>Create unit</Button></div>
  </form>
}
