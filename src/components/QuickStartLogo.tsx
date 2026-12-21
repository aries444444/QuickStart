/**
 * QuickStart brand mark: geometric Q ring with an embedded Start play arrow.
 */
export function QuickStartLogo({
  size = 24,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" rx="15" fill="currentColor" fillOpacity="0.1" />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="14"
        stroke="currentColor"
        strokeOpacity="0.24"
        strokeWidth="2"
      />
      <circle cx="30" cy="30" r="15.5" stroke="currentColor" strokeWidth="5.4" />
      <path
        d="M35.5 35.5L48.5 48.5"
        stroke="currentColor"
        strokeWidth="5.6"
        strokeLinecap="round"
      />
      <path d="M26 24.5L34.5 30L26 35.5V24.5Z" fill="currentColor" />
    </svg>
  )
}
