/** A lime wax seal with the K pressed into it. It stamps down when it first appears. */
export function WaxSeal({ size = 92, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} role="img" aria-label="Sealed" style={{ animation: 'seal-in 520ms cubic-bezier(0.2, 1.5, 0.4, 1) both' }}>
      <defs>
        <radialGradient id="wax" cx="0.36" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#e4ff9c" />
          <stop offset="0.45" stopColor="#c8f26a" />
          <stop offset="1" stopColor="#7c9f35" />
        </radialGradient>
        <radialGradient id="wax-well" cx="0.62" cy="0.7" r="0.8">
          <stop offset="0" stopColor="#c8f26a" />
          <stop offset="1" stopColor="#8fb14a" />
        </radialGradient>
      </defs>
      <path
        d="M60 5C72 3 80 11 90 14C101 18 110 25 111 37C112 47 117 54 115 65C113 77 108 83 102 91C95 100 88 109 76 111C66 113 59 117 48 113C37 110 29 106 21 98C12 90 9 82 8 71C6 60 4 51 10 41C15 31 19 24 29 17C39 11 48 7 60 5Z"
        fill="url(#wax)"
      />
      <circle cx="60" cy="60" r="39" fill="url(#wax-well)" stroke="#6f9130" strokeOpacity="0.55" strokeWidth="1.5" />
      <g transform="translate(39 39) scale(0.5)" fill="#3c5613">
        <path d="M0 0H18V84H0ZM28 0H84L28 39.5ZM28 84H84L28 44.5Z" />
      </g>
      <g transform="translate(40 40.4) scale(0.5)" fill="none" stroke="#efffc4" strokeOpacity="0.35" strokeWidth="2">
        <path d="M18 0V84H0M84 84L28 44.5" />
      </g>
    </svg>
  )
}
