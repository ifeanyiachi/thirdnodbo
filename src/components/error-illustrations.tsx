const SHARED = { xmlns: 'http://www.w3.org/2000/svg', width: 120, height: 120, fill: 'none' } as const

export function NotFoundIllustration({ className }: { className?: string }) {
  return (
    <svg {...SHARED} viewBox="0 0 120 120" className={className}>
      <rect x="28" y="16" width="52" height="68" rx="6" className="fill-brand/10 stroke-brand/30" strokeWidth="2" />
      <line x1="40" y1="32" x2="68" y2="32" className="stroke-brand/20" strokeWidth="2" strokeLinecap="round" />
      <line x1="40" y1="42" x2="64" y2="42" className="stroke-brand/20" strokeWidth="2" strokeLinecap="round" />
      <line x1="40" y1="52" x2="58" y2="52" className="stroke-brand/20" strokeWidth="2" strokeLinecap="round" />
      <line x1="40" y1="62" x2="56" y2="62" className="stroke-brand/20" strokeWidth="2" strokeLinecap="round" />
      <circle cx="78" cy="76" r="20" className="fill-background stroke-brand" strokeWidth="2.5" />
      <circle cx="78" cy="76" r="14" className="stroke-brand/40" strokeWidth="1.5" fill="none" />
      <line x1="92" y1="90" x2="104" y2="102" className="stroke-brand" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M75 70c0-3.5 2.5-5.5 5-5.5s4 2 4 4c0 2.5-3 3-3 5.5"
        className="stroke-brand"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="81" cy="82" r="1.2" className="fill-brand" />
    </svg>
  )
}

export function PermissionIllustration({ className }: { className?: string }) {
  return (
    <svg {...SHARED} viewBox="0 0 120 120" className={className}>
      <path
        d="M60 14L26 30v28c0 22 14.5 38.5 34 46 19.5-7.5 34-24 34-46V30L60 14z"
        className="fill-brand/10 stroke-brand/30"
        strokeWidth="2"
      />
      <path
        d="M60 22L32 35v23c0 18.5 12 32 28 38.5 16-6.5 28-20 28-38.5V35L60 22z"
        className="fill-brand/5"
        fill="currentColor"
        stroke="none"
      />
      <rect x="48" y="56" width="24" height="20" rx="4" className="fill-brand/20 stroke-brand" strokeWidth="2" />
      <path
        d="M52 56V48a8 8 0 0116 0v8"
        className="stroke-brand"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="60" cy="64" r="3" className="fill-brand" />
      <rect x="59" y="66" width="2" height="5" rx="1" className="fill-brand" />
    </svg>
  )
}

export function NetworkIllustration({ className }: { className?: string }) {
  return (
    <svg {...SHARED} viewBox="0 0 120 120" className={className}>
      <path
        d="M30 68a18 18 0 010-36 18 18 0 0130-10 22 22 0 0132 14 14 14 0 01-2 28H30z"
        className="fill-brand/10 stroke-brand/30"
        strokeWidth="2"
      />
      <path d="M36 82L50 96" className="stroke-brand" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="34" cy="80" r="3" className="fill-brand/30 stroke-brand" strokeWidth="1.5" />
      <path d="M84 82L70 96" className="stroke-brand" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="86" cy="80" r="3" className="fill-brand/30 stroke-brand" strokeWidth="1.5" />
      <path
        d="M52 96l4-6 4 6 4-6 4 6"
        className="stroke-brand/50"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <line x1="54" y1="44" x2="66" y2="56" className="stroke-brand" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="66" y1="44" x2="54" y2="56" className="stroke-brand" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

export function GenericErrorIllustration({ className }: { className?: string }) {
  return (
    <svg {...SHARED} viewBox="0 0 120 120" className={className}>
      <path
        d="M60 18L14 98h92L60 18z"
        className="fill-brand/10 stroke-brand/30"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M60 28L22 92h76L60 28z" className="fill-brand/5" stroke="none" />
      <line x1="60" y1="50" x2="60" y2="70" className="stroke-brand" strokeWidth="3" strokeLinecap="round" />
      <circle cx="60" cy="80" r="2" className="fill-brand" />
      <circle cx="90" cy="24" r="10" className="fill-brand/10 stroke-brand/30" strokeWidth="1.5" />
      <circle cx="90" cy="24" r="4" className="fill-background stroke-brand/40" strokeWidth="1.5" />
      <line x1="90" y1="12" x2="90" y2="16" className="stroke-brand/30" strokeWidth="2" strokeLinecap="round" />
      <line x1="90" y1="32" x2="90" y2="36" className="stroke-brand/30" strokeWidth="2" strokeLinecap="round" />
      <line x1="78" y1="24" x2="82" y2="24" className="stroke-brand/30" strokeWidth="2" strokeLinecap="round" />
      <line x1="98" y1="24" x2="102" y2="24" className="stroke-brand/30" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
