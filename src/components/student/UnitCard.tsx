import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { thumbnailUrl } from '../../lib/storage'
import { Badge, ProgressBar } from '../ui'

type Props = {
  unit: {
    id: string
    code: string
    title: string
    semester: number | null
    year_of_study: number | null
    courseName: string | null
    universityName?: string | null
    thumbnailPath?: string | null
  }
  enrolled?: boolean
  progress?: { completed: number; total: number; percent: number }
  footer: ReactNode
}

export default function UnitCard({ unit, enrolled = false, progress, footer }: Props) {
  const image = thumbnailUrl(unit.thumbnailPath)
  const term = [
    unit.year_of_study ? `Year ${unit.year_of_study}` : null,
    unit.semester ? `semester ${unit.semester}` : null,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-charcoal transition-colors hover:border-electric/60">
      {image && <img src={image} alt="" loading="lazy" className="aspect-[16/7] w-full object-cover" />}
      <div className="flex flex-1 flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="inline-flex rounded-md bg-navy px-2.5 py-1 text-sm font-semibold text-electric">{unit.code}</p>
        {enrolled && <Badge tone="success">Enrolled</Badge>}
      </div>

      <h3 className="mt-4 font-display text-xl font-bold leading-snug tracking-tight">
        <Link to={`/app/units/${unit.id}`} className="hover:underline">
          {unit.title}
        </Link>
      </h3>

      {unit.courseName && <p className="mt-2 text-sm text-muted">{unit.courseName}</p>}
      {unit.universityName && <p className="text-sm text-muted">{unit.universityName}</p>}
      {term && <p className="mt-1 text-sm text-muted">{term}</p>}

      {progress && (
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs text-muted">
            <span>
              {progress.completed} of {progress.total} episodes
            </span>
            <span>{progress.percent}%</span>
          </div>
          <ProgressBar value={progress.percent} label={`Progress in ${unit.title}`} />
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">{footer}</div>
      </div>
    </article>
  )
}
