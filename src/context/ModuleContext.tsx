import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { unwrap } from '../lib/db'
import { supabase } from '../lib/supabase'

export type ModuleUniversity = { id: string; name: string; short_name: string | null }
export type ModuleCourse = { id: string; university_id: string; code: string; name: string }
export type ModuleSelection = { universityId: string; courseId: string; year: number; semester: number }

type ModuleContextValue = {
  universities: ModuleUniversity[]
  courses: ModuleCourse[]
  selection: ModuleSelection
  university: ModuleUniversity | null
  course: ModuleCourse | null
  ready: boolean
  setUniversity: (id: string) => void
  setCourse: (id: string) => void
  setYear: (year: number) => void
  setSemester: (semester: number) => void
}

const Context = createContext<ModuleContextValue | null>(null)
const emptySelection: ModuleSelection = { universityId: '', courseId: '', year: 1, semester: 1 }

export function ModuleProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth()
  const [universities, setUniversities] = useState<ModuleUniversity[]>([])
  const [courses, setCourses] = useState<ModuleCourse[]>([])
  const [selection, setSelection] = useState<ModuleSelection>(emptySelection)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const [uniRows, courseRows] = await Promise.all([
          supabase.from('universities').select('id,name,short_name').eq('is_active', true).order('name').then(unwrap),
          supabase.from('courses').select('id,university_id,code,name').eq('is_published', true).order('code').then(unwrap),
        ])
        if (!alive) return
        setUniversities(uniRows)
        setCourses(courseRows)
      } catch {
        if (alive) { setUniversities([]); setCourses([]) }
      }
    }
    void load()
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!user?.id || !profile) return
    const key = `smartstudy-active-module:${user.id}`
    let next = emptySelection
    try {
      const saved = sessionStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as ModuleSelection
        if (parsed.universityId && parsed.courseId && parsed.year >= 1 && parsed.year <= 4 && parsed.semester >= 1 && parsed.semester <= 2) {
          next = parsed
        }
      } else if (profile.university_id && profile.course_id) {
        next = {
          universityId: profile.university_id,
          courseId: profile.course_id,
          year: profile.year_of_study ?? 1,
          semester: profile.semester ?? 1,
        }
      }
    } catch {
      if (profile.university_id && profile.course_id) {
        next = { universityId: profile.university_id, courseId: profile.course_id, year: profile.year_of_study ?? 1, semester: profile.semester ?? 1 }
      }
    }
    setSelection(next)
    setReady(true)
  }, [user?.id, profile])

  useEffect(() => {
    if (!ready || !user?.id) return
    sessionStorage.setItem(`smartstudy-active-module:${user.id}`, JSON.stringify(selection))
  }, [ready, user?.id, selection])

  const value = useMemo<ModuleContextValue>(() => {
    const university = universities.find((item) => item.id === selection.universityId) ?? null
    const course = courses.find((item) => item.id === selection.courseId && item.university_id === selection.universityId) ?? null
    return {
      universities,
      courses: courses.filter((item) => item.university_id === selection.universityId),
      selection,
      university,
      course,
      ready,
      setUniversity: (id) => setSelection((old) => ({ ...old, universityId: id, courseId: '', year: 1, semester: 1 })),
      setCourse: (id) => setSelection((old) => ({ ...old, courseId: id, year: 1, semester: 1 })),
      setYear: (year) => setSelection((old) => ({ ...old, year, semester: 1 })),
      setSemester: (semester) => setSelection((old) => ({ ...old, semester })),
    }
  }, [universities, courses, selection, ready])

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useActiveModule() {
  const value = useContext(Context)
  if (!value) throw new Error('useActiveModule must be used inside ModuleProvider.')
  return value
}

export function moduleIsComplete(module: ModuleSelection) {
  return Boolean(module.universityId && module.courseId && module.year >= 1 && module.year <= 4 && module.semester >= 1 && module.semester <= 2)
}
