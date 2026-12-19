const benefits = [
  {
    title: 'Lectures in short episodes',
    body: 'Each unit is split into episodes you can finish between classes. SmartStudy remembers where you stopped, on any device.',
  },
  {
    title: 'Revision notes and past papers',
    body: 'Download the PDFs your lecturers publish for each unit, with past papers grouped by exam year.',
  },
  {
    title: 'Enrol in single units',
    body: 'Take only the units you need this semester, without signing up for a whole programme at once.',
  },
  {
    title: 'Notes, bookmarks and checklists that stay private',
    body: 'Write notes at the exact second of a lecture and save episodes for later. Only you can see them.',
  },
  {
    title: 'Progress you can see',
    body: 'Mark episodes as complete and watch each unit fill up as you get closer to exam day.',
  },
]

export default function Benefits() {
  return (
    <section id="benefits" className="scroll-mt-20 border-y border-line bg-charcoal">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-20 lg:py-28">
        <div>
          <div className="lg:sticky lg:top-28">
            <h2 className="font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              Built around how you actually study.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
              Everything for a unit lives in one place, so you spend your time learning instead of hunting for links.
            </p>
          </div>
        </div>

        <ul className="relative space-y-10 border-l border-line pl-8">
          {benefits.map((benefit) => (
            <li key={benefit.title} className="relative">
              <span
                className="absolute -left-[37px] top-2 size-2.5 rounded-full bg-brand ring-4 ring-charcoal"
                aria-hidden="true"
              />
              <h3 className="font-display text-xl font-bold tracking-tight">{benefit.title}</h3>
              <p className="mt-2 max-w-xl leading-relaxed text-muted">{benefit.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
