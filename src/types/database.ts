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
export type VideoSourceType = 'YOUTUBE' | 'EXTERNAL_URL'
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
  year_of_study: number | null
  semester: number | null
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
          {
            foreignKeyName: 'units_course_university_fkey'
            columns: ['course_id', 'university_id']
            isOneToOne: false
            referencedRelation: 'courses'
            referencedColumns: ['id', 'university_id']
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
    }
    Views: { [_ in never]: never }
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      resolve_login_email: { Args: { identifier: string }; Returns: string | null }
      is_username_available: { Args: { p_username: string }; Returns: boolean }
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
