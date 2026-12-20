import { Link } from 'react-router'
import { buttonStyles, PageHeader } from '../../components/ui'
import { Icon, type IconName } from '../../components/student/icons'

type Props = {
  title: string
  icon: IconName
  intro: string
  planned: string[]
}

function ComingSoon({ title, icon, intro, planned }: Props) {
  return (
    <div>
      <PageHeader title={title} description={intro} />

      <div className="max-w-2xl rounded-2xl border border-line bg-charcoal p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-navy text-electric">
            <Icon name={icon} className="size-6" />
          </span>
          <p className="font-display text-xl font-bold tracking-tight">This page opens in the next release</p>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-muted">What you will be able to do here:</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
          {planned.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/app" className={buttonStyles.primary}>
            Back to dashboard
          </Link>
          <Link to="/app/units" className={buttonStyles.secondary}>
            Browse units
          </Link>
        </div>
      </div>
    </div>
  )
}

export function PastPapersPage() {
  return (
    <ComingSoon
      title="Past papers"
      icon="papers"
      intro="Previous exam papers for your units."
      planned={[
        'Open past papers for any unit you are enrolled in',
        'Filter by exam year',
        'Download papers as PDF files',
      ]}
    />
  )
}

export function RevisionMaterialsPage() {
  return (
    <ComingSoon
      title="Revision materials"
      icon="revision"
      intro="Notes and handouts published for your units."
      planned={['Browse revision notes by unit', 'Preview and download PDF files', 'See what was added most recently']}
    />
  )
}

export function BookmarksPage() {
  return (
    <ComingSoon
      title="My bookmarks"
      icon="bookmark"
      intro="Episodes you saved to come back to."
      planned={['Save any episode with one click', 'Add a short note to each bookmark', 'Jump straight back to the episode']}
    />
  )
}

export function NotesPage() {
  return (
    <ComingSoon
      title="My notes"
      icon="notes"
      intro="Your private notes, kept per unit and per episode."
      planned={[
        'Write notes while you watch and link them to a moment in the video',
        'Search and edit your notes',
        'Keep them private: only you can read them',
      ]}
    />
  )
}

export function StudyProgressPage() {
  return (
    <ComingSoon
      title="Study progress"
      icon="progress"
      intro="A fuller view of how your studying is going."
      planned={['Progress for every enrolled unit', 'Completed and in-progress episodes in one place', 'Study checklists with due dates']}
    />
  )
}

export function ProfilePage() {
  return (
    <ComingSoon
      title="My profile"
      icon="profile"
      intro="The details SmartStudy has about you."
      planned={['Update your name, university, programme, year and semester', 'Change your username', 'Review your account details']}
    />
  )
}

export function SettingsPage() {
  return (
    <ComingSoon
      title="Settings"
      icon="settings"
      intro="Preferences for your account."
      planned={['Change your password', 'Choose your default playback speed', 'Manage your account']}
    />
  )
}
