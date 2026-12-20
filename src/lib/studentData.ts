import { supabase } from './supabase'
import { unwrap } from './db'
import { PROGRESS_COLUMNS, type ProgressRow } from './progress'

export type EnrolledUnit = {
  id: string
  code: string
  title: string
  course_id: string
  semester: number | null
  year_of_study: number | null
  courseName: string | null
  thumbnailPath: string | null
  enrolledAt: string
}

export type EpisodeLite = {
  id: string
  unit_id: string
  title: string
  position: number
  duration_seconds: number | null
}

export type EnrolledLearning = {
  units: EnrolledUnit[]
  episodes: EpisodeLite[]
  /** Every progress row of the student, including units they have since left. */
  progress: ProgressRow[]
}

/** The student's enrolled units, the published episodes in them, and all of their progress rows. */
export async function loadEnrolledLearning(userId: string): Promise<EnrolledLearning> {
  const enrolments = unwrap(
    await supabase
      .from('unit_enrolments')
      .select('unit_id, enrolled_at, units!inner(id, code, title, course_id, semester, year_of_study, thumbnail_path, courses!units_course_id_fkey(name))')
      .eq('user_id', userId)
      .order('enrolled_at', { ascending: false }),
  )

  const units: EnrolledUnit[] = enrolments.map((row) => ({
    id: row.units.id,
    code: row.units.code,
    title: row.units.title,
    course_id: row.units.course_id,
    semester: row.units.semester,
    year_of_study: row.units.year_of_study,
    courseName: row.units.courses?.name ?? null,
    thumbnailPath: row.units.thumbnail_path,
    enrolledAt: row.enrolled_at,
  }))

  const progressQuery = supabase.from('learning_progress').select(PROGRESS_COLUMNS).eq('user_id', userId)

  if (units.length === 0) {
    return { units, episodes: [], progress: unwrap(await progressQuery) }
  }

  const [episodes, progress] = await Promise.all([
    supabase
      .from('episodes')
      .select('id, unit_id, title, position, duration_seconds')
      .in(
        'unit_id',
        units.map((unit) => unit.id),
      )
      .eq('is_published', true)
      .order('position')
      .then(unwrap),
    progressQuery.then(unwrap),
  ])

  return { units, episodes, progress }
}
