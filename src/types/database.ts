export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type Relationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne: boolean
  referencedRelation: string
  referencedColumns: string[]
}

type TableDef<R, Optional extends keyof R, Rel extends Relationship[] = []> = {
  Row: R
  Insert: Omit<R, Optional> & Partial<Pick<R, Optional>>
  Update: Partial<R>
  Relationships: Rel
}

// ---------------------------------------------------------------------------
// Row types (one per table, matching the PostgreSQL schema exactly)
// ---------------------------------------------------------------------------

export type UserRole = 'STUDENT' | 'ADMIN'
export type EnrolmentStatus = 'ACTIVE' | 'COMPLETED' | 'DROPPED'
export type ProgressStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED'
export type VideoSourceType = 'YOUTUBE' | 'EXTERNAL_URL' | 'MP4_STORAGE'
export type DocType = 'REVISION_NOTES' | 'PAST_PAPER'
export type DocBucket = 'revision-docs' | 'past-papers'
export type DocTag = 'SUPPLEMENTARY' | 'SPECIAL' | 'MODEL_ANSWER'

export type UniversityRow = {
  id: string
  name: string
  short_name: string | null
  country: string | null
  website: string | null
  logo_path: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type CourseRow = {
  id: string
  university_id: string
  code: string
  name: string
  description: string | null
  duration_years: number | null
  thumbnail_path: string | null
  is_published: boolean
  created_at: string
  updated_at: string
}

export type UnitRow = {
  id: string
  course_id: string
  code: string
  title: string
  description: string | null
  year_of_study: number
  semester: number
  position: number
  is_published: boolean
  created_at: string
  updated_at: string
  thumbnail_path: string | null
  university_id: string
}


export type EpisodeRow = {
  id: string
  unit_id: string
  title: string
  description: string | null
  position: number
  duration_seconds: number | null
  is_published: boolean
  created_at: string
  updated_at: string
  thumbnail_path: string | null
}

export type VideoResourceRow = {
  id: string
  episode_id: string
  title: string
  source_type: VideoSourceType
  youtube_video_id: string | null
  external_url: string | null
  /** Object path in the private episode-videos bucket. Required when source_type is MP4_STORAGE. */
  storage_path: string | null
  is_unlisted: boolean
  /** Generated column: never sent on insert or update. */
  embed_url: string | null
  thumbnail_path: string | null
  duration_seconds: number | null
  position: number
  is_published: boolean
  created_at: string
  updated_at: string
}

export type ProfileRow = {
  id: string
  email: string | null
  full_name: string | null
  avatar_url: string | null
  role: UserRole
  university_id: string | null
  course_id: string | null
  year_of_study: number | null
  created_at: string
  updated_at: string
  username: string | null
  semester: number | null
  is_suspended: boolean
}

export type EnrolmentRow = {
  id: string
  user_id: string
  course_id: string
  status: EnrolmentStatus
  enrolled_at: string
  created_at: string
  updated_at: string
}

export type LearningProgressRow = {
  id: string
  user_id: string
  episode_id: string
  status: ProgressStatus
  progress_percent: number
  last_position_seconds: number
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type BookmarkRow = {
  id: string
  user_id: string
  episode_id: string | null
  document_id: string | null
  note: string | null
  created_at: string
  updated_at: string
}

export type PersonalNoteRow = {
  id: string
  user_id: string
  unit_id: string | null
  episode_id: string | null
  title: string | null
  content: string
  video_timestamp_seconds: number | null
  created_at: string
  updated_at: string
}

export type RevisionDocumentRow = {
  id: string
  unit_id: string
  uploaded_by: string | null
  title: string
  description: string | null
  doc_type: DocType
  bucket: DocBucket
  storage_path: string
  file_size_bytes: number | null
  exam_year: number | null
  is_published: boolean
  created_at: string
  updated_at: string
  tags: DocTag[]
}

export type AdminLogRow = {
  id: string
  admin_id: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  details: Json
  created_at: string
}

export type StudyChecklistRow = {
  id: string
  user_id: string
  unit_id: string | null
  title: string
  description: string | null
  due_date: string | null
  is_completed: boolean
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type UnitEnrolmentRow = {
  id: string
  user_id: string
  unit_id: string
  enrolled_at: string
}

// ---------------------------------------------------------------------------
// AI Examiner (migration 006). Module columns are filled by a database trigger from unit_id.
// ---------------------------------------------------------------------------

export type AiQuestionStatus = 'DRAFT' | 'APPROVED' | 'REJECTED'
export type AiDifficulty = 'EASY' | 'MEDIUM' | 'HARD'
export type AiQuestionType = 'SHORT_ANSWER' | 'ESSAY' | 'CALCULATION' | 'MCQ' | 'PROBLEM_SOLVING'
export type AiContentSource = 'EXTRACTED' | 'AI_GENERATED' | 'MANUAL'
export type AiJobType = 'EXTRACT_PAPER' | 'GENERATE_QUESTIONS'
export type AiJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED'
export type AiExamStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED'
export type AiResultsRelease = 'IMMEDIATE' | 'AFTER_CLOSE' | 'MANUAL'
export type AiAttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'MARKING' | 'MARKED' | 'REVIEWED' | 'MARKING_FAILED'
export type AiReviewStatus = 'AI_MARKED' | 'NEEDS_REVIEW' | 'REVIEWED'

type ModuleColumns = {
  university_id: string
  course_id: string
  year_of_study: number
  semester: number
}
type ModuleColumnKeys = keyof ModuleColumns

export type AiRubricPoint = { point: string; marks: number; keywords?: string[]; partial_credit?: string }

export type AiQuestionBankRow = ModuleColumns & {
  id: string
  unit_id: string
  title: string
  description: string | null
  status: 'ACTIVE' | 'ARCHIVED'
  created_by: string | null
  created_at: string
  updated_at: string
}

export type AiQuestionRow = ModuleColumns & {
  id: string
  unit_id: string
  bank_id: string
  parent_question_id: string | null
  label: string | null
  position: number
  question_text: string
  marks: number
  topic: string | null
  difficulty: AiDifficulty
  question_type: AiQuestionType
  source: AiContentSource
  source_document_id: string | null
  source_page: number | null
  status: AiQuestionStatus
  approved_by: string | null
  approved_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

/** Protected: only admins (and the service role) can read this table. */
export type AiQuestionAnswerKeyRow = ModuleColumns & {
  question_id: string
  unit_id: string
  model_answer: string | null
  marking_rubric: AiRubricPoint[]
  marking_notes: string | null
  source: AiContentSource
  created_at: string
  updated_at: string
}

export type AiJobRow = ModuleColumns & {
  id: string
  unit_id: string
  bank_id: string
  job_type: AiJobType
  paper_document_id: string | null
  scheme_document_id: string | null
  params: Json
  status: AiJobStatus
  error_message: string | null
  questions_created: number
  model: string | null
  prompt_version: string | null
  requested_by: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
}

export type AiExaminationRow = ModuleColumns & {
  id: string
  unit_id: string
  bank_id: string
  title: string
  instructions: string | null
  duration_minutes: number
  total_marks: number
  opens_at: string | null
  closes_at: string | null
  max_attempts: number
  shuffle_questions: boolean
  results_release: AiResultsRelease
  status: AiExamStatus
  published_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type AiExaminationQuestionRow = ModuleColumns & {
  id: string
  unit_id: string
  exam_id: string
  question_id: string
  position: number
  marks: number
  created_at: string
}

export type AiExamAttemptRow = ModuleColumns & {
  id: string
  unit_id: string
  exam_id: string
  user_id: string
  attempt_no: number
  status: AiAttemptStatus
  started_at: string
  deadline_at: string
  submitted_at: string | null
  submitted_overdue: boolean
  total_marks: number
  score: number | null
  results_released_at: string | null
  created_at: string
  updated_at: string
}

export type AiAttemptAnswerRow = ModuleColumns & {
  id: string
  unit_id: string
  attempt_id: string
  exam_id: string
  question_id: string
  answer_text: string
  saved_at: string
}

export type AiMarkingResultRow = ModuleColumns & {
  id: string
  unit_id: string
  attempt_id: string
  attempt_answer_id: string
  question_id: string
  max_score: number
  ai_score: number
  final_score: number
  feedback: string | null
  missing_points: string[]
  confidence: number | null
  review_status: AiReviewStatus
  created_at: string
  updated_at: string
}

/** Protected: the exact rubric and model answer used for each marked answer. Admin only. */
export type AiMarkingAuditRow = {
  result_id: string
  unit_id: string
  rubric_snapshot: Json
  model_answer_snapshot: string | null
  ai_model: string
  prompt_version: string
  injection_flagged: boolean
  created_at: string
}

export type AiReviewOverrideRow = ModuleColumns & {
  id: string
  unit_id: string
  result_id: string
  reviewer_id: string
  previous_score: number
  new_score: number
  reason: string
  created_at: string
}

export type AiRevisionRecommendationRow = ModuleColumns & {
  id: string
  unit_id: string
  attempt_id: string
  user_id: string
  topic: string
  recommendation: string
  priority: number
  episode_id: string | null
  document_id: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// Database type consumed by createClient<Database>()
// ---------------------------------------------------------------------------

export type Database = {
  public: {
    Tables: {
      universities: TableDef<
        UniversityRow,
        'id' | 'short_name' | 'country' | 'website' | 'logo_path' | 'is_active' | 'created_at' | 'updated_at'
      >
      courses: TableDef<
        CourseRow,
        | 'id'
        | 'description'
        | 'duration_years'
        | 'thumbnail_path'
        | 'is_published'
        | 'created_at'
        | 'updated_at',
        [
          {
            foreignKeyName: 'courses_university_id_fkey'
            columns: ['university_id']
            isOneToOne: false
            referencedRelation: 'universities'
            referencedColumns: ['id']
          },
        ]
      >
      units: TableDef<
        UnitRow,
        | 'id'
        | 'description'
        | 'year_of_study'
        | 'semester'
        | 'position'
        | 'is_published'
        | 'created_at'
        | 'updated_at'
        | 'thumbnail_path',
        [
          {
            foreignKeyName: 'units_course_id_fkey'
            columns: ['course_id']
            isOneToOne: false
            referencedRelation: 'courses'
            referencedColumns: ['id']
          },
        ]
      >


      
      episodes: TableDef<
        EpisodeRow,
        | 'id'
        | 'description'
        | 'position'
        | 'duration_seconds'
        | 'is_published'
        | 'created_at'
        | 'updated_at'
        | 'thumbnail_path',
        [
          {
            foreignKeyName: 'episodes_unit_id_fkey'
            columns: ['unit_id']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['id']
          },
        ]
      >
      video_resources: {
        Row: VideoResourceRow
        Insert: Omit<
          VideoResourceRow,
          | 'embed_url'
          | 'id'
          | 'source_type'
          | 'youtube_video_id'
          | 'external_url'
          | 'storage_path'
          | 'is_unlisted'
          | 'thumbnail_path'
          | 'duration_seconds'
          | 'position'
          | 'is_published'
          | 'created_at'
          | 'updated_at'
        > &
          Partial<
            Pick<
              VideoResourceRow,
              | 'id'
              | 'source_type'
              | 'youtube_video_id'
              | 'external_url'
              | 'storage_path'
              | 'is_unlisted'
              | 'thumbnail_path'
              | 'duration_seconds'
              | 'position'
              | 'is_published'
              | 'created_at'
              | 'updated_at'
            >
          > & { embed_url?: never }
        Update: Partial<Omit<VideoResourceRow, 'embed_url'>> & { embed_url?: never }
        Relationships: [
          {
            foreignKeyName: 'video_resources_episode_id_fkey'
            columns: ['episode_id']
            isOneToOne: false
            referencedRelation: 'episodes'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: TableDef<
        ProfileRow,
        | 'email'
        | 'full_name'
        | 'avatar_url'
        | 'role'
        | 'university_id'
        | 'course_id'
        | 'year_of_study'
        | 'created_at'
        | 'updated_at'
        | 'username'
        | 'semester'
        | 'is_suspended',
        [
          {
            foreignKeyName: 'profiles_university_id_fkey'
            columns: ['university_id']
            isOneToOne: false
            referencedRelation: 'universities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'profiles_course_id_fkey'
            columns: ['course_id']
            isOneToOne: false
            referencedRelation: 'courses'
            referencedColumns: ['id']
          },
        ]
      >
      enrolments: TableDef<
        EnrolmentRow,
        'id' | 'status' | 'enrolled_at' | 'created_at' | 'updated_at',
        [
          {
            foreignKeyName: 'enrolments_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'enrolments_course_id_fkey'
            columns: ['course_id']
            isOneToOne: false
            referencedRelation: 'courses'
            referencedColumns: ['id']
          },
        ]
      >
      learning_progress: TableDef<
        LearningProgressRow,
        | 'id'
        | 'status'
        | 'progress_percent'
        | 'last_position_seconds'
        | 'completed_at'
        | 'created_at'
        | 'updated_at',
        [
          {
            foreignKeyName: 'learning_progress_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'learning_progress_episode_id_fkey'
            columns: ['episode_id']
            isOneToOne: false
            referencedRelation: 'episodes'
            referencedColumns: ['id']
          },
        ]
      >
      bookmarks: TableDef<
        BookmarkRow,
        'id' | 'episode_id' | 'document_id' | 'note' | 'created_at' | 'updated_at',
        [
          {
            foreignKeyName: 'bookmarks_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'bookmarks_episode_id_fkey'
            columns: ['episode_id']
            isOneToOne: false
            referencedRelation: 'episodes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'bookmarks_document_id_fkey'
            columns: ['document_id']
            isOneToOne: false
            referencedRelation: 'revision_documents'
            referencedColumns: ['id']
          },
        ]
      >
      personal_notes: TableDef<
        PersonalNoteRow,
        'id' | 'unit_id' | 'episode_id' | 'title' | 'video_timestamp_seconds' | 'created_at' | 'updated_at',
        [
          {
            foreignKeyName: 'personal_notes_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'personal_notes_unit_id_fkey'
            columns: ['unit_id']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'personal_notes_episode_id_fkey'
            columns: ['episode_id']
            isOneToOne: false
            referencedRelation: 'episodes'
            referencedColumns: ['id']
          },
        ]
      >
      revision_documents: TableDef<
        RevisionDocumentRow,
        | 'id'
        | 'uploaded_by'
        | 'description'
        | 'doc_type'
        | 'bucket'
        | 'file_size_bytes'
        | 'exam_year'
        | 'is_published'
        | 'created_at'
        | 'updated_at'
        | 'tags',
        [
          {
            foreignKeyName: 'revision_documents_unit_id_fkey'
            columns: ['unit_id']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'revision_documents_uploaded_by_fkey'
            columns: ['uploaded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      >
      admin_logs: TableDef<
        AdminLogRow,
        'id' | 'admin_id' | 'entity_type' | 'entity_id' | 'details' | 'created_at',
        [
          {
            foreignKeyName: 'admin_logs_admin_id_fkey'
            columns: ['admin_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      >
      study_checklists: TableDef<
        StudyChecklistRow,
        | 'id'
        | 'unit_id'
        | 'description'
        | 'due_date'
        | 'is_completed'
        | 'completed_at'
        | 'created_at'
        | 'updated_at',
        [
          {
            foreignKeyName: 'study_checklists_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'study_checklists_unit_id_fkey'
            columns: ['unit_id']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['id']
          },
        ]
      >
      unit_enrolments: TableDef<
        UnitEnrolmentRow,
        'id' | 'enrolled_at',
        [
          {
            foreignKeyName: 'unit_enrolments_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'unit_enrolments_unit_id_fkey'
            columns: ['unit_id']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['id']
          },
        ]
      >
      ai_question_banks: TableDef<
        AiQuestionBankRow,
        ModuleColumnKeys | 'id' | 'description' | 'status' | 'created_by' | 'created_at' | 'updated_at'
      >
      ai_questions: TableDef<
        AiQuestionRow,
        | ModuleColumnKeys
        | 'id'
        | 'parent_question_id'
        | 'label'
        | 'position'
        | 'marks'
        | 'topic'
        | 'difficulty'
        | 'question_type'
        | 'source'
        | 'source_document_id'
        | 'source_page'
        | 'status'
        | 'approved_by'
        | 'approved_at'
        | 'created_by'
        | 'created_at'
        | 'updated_at'
      >
      ai_question_answer_keys: TableDef<
        AiQuestionAnswerKeyRow,
        ModuleColumnKeys | 'model_answer' | 'marking_rubric' | 'marking_notes' | 'source' | 'created_at' | 'updated_at'
      >
      ai_jobs: TableDef<
        AiJobRow,
        | ModuleColumnKeys
        | 'id'
        | 'paper_document_id'
        | 'scheme_document_id'
        | 'params'
        | 'status'
        | 'error_message'
        | 'questions_created'
        | 'model'
        | 'prompt_version'
        | 'requested_by'
        | 'started_at'
        | 'finished_at'
        | 'created_at'
      >
      ai_examinations: TableDef<
        AiExaminationRow,
        | ModuleColumnKeys
        | 'id'
        | 'instructions'
        | 'total_marks'
        | 'opens_at'
        | 'closes_at'
        | 'max_attempts'
        | 'shuffle_questions'
        | 'results_release'
        | 'status'
        | 'published_at'
        | 'created_by'
        | 'created_at'
        | 'updated_at'
      >
      ai_examination_questions: TableDef<
        AiExaminationQuestionRow,
        ModuleColumnKeys | 'id' | 'position' | 'marks' | 'created_at'
      >
      ai_exam_attempts: TableDef<
        AiExamAttemptRow,
        | ModuleColumnKeys
        | 'id'
        | 'attempt_no'
        | 'status'
        | 'started_at'
        | 'submitted_at'
        | 'submitted_overdue'
        | 'total_marks'
        | 'score'
        | 'results_released_at'
        | 'created_at'
        | 'updated_at'
      >
      ai_attempt_answers: TableDef<
        AiAttemptAnswerRow,
        ModuleColumnKeys | 'id' | 'answer_text' | 'saved_at'
      >
      ai_marking_results: TableDef<
        AiMarkingResultRow,
        | ModuleColumnKeys
        | 'id'
        | 'feedback'
        | 'missing_points'
        | 'confidence'
        | 'review_status'
        | 'created_at'
        | 'updated_at'
      >
      ai_marking_audit: TableDef<AiMarkingAuditRow, 'rubric_snapshot' | 'model_answer_snapshot' | 'injection_flagged' | 'created_at'>
      ai_review_overrides: TableDef<
        AiReviewOverrideRow,
        ModuleColumnKeys | 'id' | 'previous_score' | 'reviewer_id' | 'created_at'
      >
      ai_revision_recommendations: TableDef<
        AiRevisionRecommendationRow,
        ModuleColumnKeys | 'id' | 'priority' | 'episode_id' | 'document_id' | 'created_at'
      >
    }
    Views: { [_ in never]: never }
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      resolve_login_email: { Args: { identifier: string }; Returns: string | null }
      is_username_available: { Args: { p_username: string }; Returns: boolean }
      start_exam_attempt: { Args: { p_exam_id: string }; Returns: string }
      save_attempt_answer: { Args: { p_attempt_id: string; p_question_id: string; p_answer: string }; Returns: undefined }
      submit_exam_attempt: { Args: { p_attempt_id: string }; Returns: undefined }
      ai_server_time: { Args: Record<PropertyKey, never>; Returns: string }
      get_attempt_review: {
        Args: { p_attempt_id: string }
        Returns: { question_id: string; model_answer: string }[]
      }
      release_exam_results: { Args: { p_exam_id: string }; Returns: number }
      admin_popular_units: {
        Args: { p_limit?: number }
        Returns: { unit_id: string; code: string; title: string; enrolments: number }[]
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Profile = ProfileRow
export type University = UniversityRow
export type Course = CourseRow
export type Unit = UnitRow
