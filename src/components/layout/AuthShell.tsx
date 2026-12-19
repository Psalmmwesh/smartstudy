import type { ReactNode } from 'react'
import Logo from '../Logo'

export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  return (
    <div className="grid min-h-screen bg-navy lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden flex-col justify-between border-r border-line bg-charcoal p-12 lg:flex">
        <Logo />
        <div>
          <p className="font-display text-4xl font-bold leading-[1.1] tracking-tight">
            Pick up the lecture you left at minute 23.
          </p>
          <p className="mt-5 max-w-sm text-base leading-relaxed text-muted">
            Episodes, revision notes and past papers for every unit, with your place saved on every device.
          </p>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy" aria-hidden="true">
          <div className="progress-fill h-full w-[38%] rounded-full bg-brand" />
        </div>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
          <Logo className="mb-8 lg:hidden" />
          <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  )
}
