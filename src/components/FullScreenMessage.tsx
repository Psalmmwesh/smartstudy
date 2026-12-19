import type { ReactNode } from 'react'
import Logo from './Logo'
import { Spinner } from './ui'

export function FullScreenLoader() {
  return (
    <div className="grid min-h-screen place-items-center bg-navy text-muted" role="status" aria-live="polite">
      <div className="flex items-center gap-3">
        <Spinner className="size-6 text-electric" />
        <span className="text-sm">Loading your account</span>
      </div>
    </div>
  )
}

export function FullScreenMessage({
  title,
  children,
  actions,
}: {
  title: string
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-navy px-6 py-12">
      <div className="w-full max-w-md">
        <Logo className="mb-8" />
        <div className="rounded-2xl border border-line bg-charcoal p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">{children}</div>
          {actions && <div className="mt-6 flex flex-wrap gap-3">{actions}</div>}
        </div>
      </div>
    </main>
  )
}
