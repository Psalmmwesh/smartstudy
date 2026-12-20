import { Badge } from '../ui'
import { Icon } from './icons'
import type { ProgressRow } from '../../lib/progress'

export default function EpisodeStatusBadge({ progress }: { progress: ProgressRow | undefined }) {
  if (progress?.status === 'COMPLETED') {
    return (
      <Badge tone="success">
        <Icon name="check" className="size-3" />
        Completed
      </Badge>
    )
  }
  if (progress?.status === 'IN_PROGRESS') {
    return <Badge tone="info">{progress.progress_percent}% watched</Badge>
  }
  return null
}
