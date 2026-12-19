import { Link } from 'react-router'

export default function Logo({ className = '' }: { className?: string }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2.5 ${className}`} aria-label="SmartStudy home">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <defs>
          <linearGradient id="logo-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3D7CFF" />
            <stop offset="1" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="#12182B" stroke="#263156" />
        <path
          d="M8 21.5c2.4 2 5.2 2.2 7.2 1 2.4-1.5 1.8-4-1.2-5.2l-3.4-1.4c-3-1.2-3.4-3.8-1-5.4 2-1.3 4.8-1.1 7.2.9"
          fill="none"
          stroke="url(#logo-gradient)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="24" cy="10" r="2" fill="url(#logo-gradient)" />
      </svg>
      <span className="font-display text-xl font-bold tracking-tight text-ink">SmartStudy</span>
    </Link>
  )
}
