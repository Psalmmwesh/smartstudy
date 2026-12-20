import { useState } from 'react'
import { Button } from '../ui'

type Props = {
  enrolled: boolean
  pending: boolean
  onEnrol: () => void
  onUnenrol: () => void
}

/** Enrol, or unenrol with an inline confirmation (progress is kept either way). */
export default function EnrolButton({ enrolled, pending, onEnrol, onUnenrol }: Props) {
  const [confirming, setConfirming] = useState(false)

  if (!enrolled) {
    return (
      <Button onClick={onEnrol} loading={pending}>
        Enrol in this unit
      </Button>
    )
  }

  if (confirming) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">Unenrol? Your progress is kept.</span>
        <Button
          variant="secondary"
          loading={pending}
          onClick={() => {
            setConfirming(false)
            onUnenrol()
          }}
        >
          Yes, unenrol
        </Button>
        <Button variant="ghost" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      </div>
    )
  }

  return (
    <Button variant="secondary" loading={pending} onClick={() => setConfirming(true)}>
      Unenrol
    </Button>
  )
}
