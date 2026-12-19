import { Link } from 'react-router'
import { buttonStyles } from '../ui'

const episodes = [
  { title: 'Arrays and memory layout', state: 'done' as const },
  { title: 'Linked lists', state: 'done' as const },
  { title: 'Binary search trees', state: 'playing' as const },
  { title: 'Hash tables', state: 'next' as const },
]

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-success" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6 10.5l2.5 2.5L14 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-electric" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.18" />
      <path d="M8 6.5v7l6-3.5-6-3.5z" fill="currentColor" />
    </svg>
  )
}

function QueueIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-muted" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 3" />
    </svg>
  )
}

export default function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:pb-28 lg:pt-24">
      <div>
        <h1 className="max-w-3xl font-display text-5xl font-extrabold leading-[1.02] tracking-tight text-ink sm:text-6xl lg:text-7xl">
          Your University Learning Journey Starts Here.
        </h1>
        <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">
          Watch your unit lectures in short episodes, download revision notes and past papers, and keep track of what
          you have finished, all organised around your own programme.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link to="/register" className={`${buttonStyles.primary} px-6 py-3.5 text-base`}>
            Create your account
          </Link>
          <a href="#units" className={`${buttonStyles.secondary} px-6 py-3.5 text-base`}>
            Browse open units
          </a>
        </div>
      </div>

      <figure aria-label="A sample unit as students see it" className="relative">
        <div className="overflow-hidden rounded-3xl border border-line bg-charcoal shadow-2xl shadow-black/40">
          <div className="h-1 bg-brand" aria-hidden="true" />
          <div className="p-6 sm:p-7">
            <p className="text-sm text-muted">Sample unit</p>
            <p className="mt-1 font-display text-2xl font-bold tracking-tight">Data Structures and Algorithms</p>
            <p className="mt-0.5 text-sm text-muted">CS 201, Semester 1</p>

            <ul className="mt-6 space-y-1">
              {episodes.map((episode) => (
                <li
                  key={episode.title}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 ${
                    episode.state === 'playing' ? 'bg-raised' : ''
                  }`}
                >
                  {episode.state === 'done' && <CheckIcon />}
                  {episode.state === 'playing' && <PlayIcon />}
                  {episode.state === 'next' && <QueueIcon />}
                  <span
                    className={`text-sm ${
                      episode.state === 'next' ? 'text-muted' : 'font-medium text-ink'
                    }`}
                  >
                    {episode.title}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted">Binary search trees</span>
                <span className="font-medium text-ink">14:20 of 23:00</span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-navy"
                role="progressbar"
                aria-valuenow={62}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Lecture progress"
              >
                <div className="progress-fill h-full w-[62%] rounded-full bg-brand" />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2 text-sm">
              <span className="rounded-lg border border-line px-3 py-1.5 text-muted">Revision notes (PDF)</span>
              <span className="rounded-lg border border-line px-3 py-1.5 text-muted">Past papers 2022 to 2024</span>
            </div>
          </div>
        </div>
      </figure>
    </section>
  )
}
