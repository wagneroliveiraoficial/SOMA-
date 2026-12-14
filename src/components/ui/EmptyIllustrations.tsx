/**
 * Minimalist geometric fintech SVG illustrations for SOMAÊ empty states.
 * Built strictly in the brand palette (#171717, #F5C400, #FFFFFF, #6B7280).
 */

export function EmptySavingsIllustration({ className = 'w-44 h-32' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 144"
      fill="none"
      className={className}
      role="img"
      aria-label="Ilustração de crescimento financeiro"
    >
      {/* Subtle architectural card backdrop */}
      <rect x="24" y="20" width="172" height="104" rx="16" fill="#F6F6F3" stroke="#E5E5E0" strokeWidth="1.5" />
      {/* Grid baselines */}
      <line x1="44" y1="98" x2="176" y2="98" stroke="#D4D4D8" strokeWidth="1.2" strokeDasharray="3 3" />
      <line x1="44" y1="74" x2="176" y2="74" stroke="#E5E5E0" strokeWidth="1" />
      <line x1="44" y1="50" x2="176" y2="50" stroke="#E5E5E0" strokeWidth="1" />

      {/* Ascending savings bars */}
      <rect x="54" y="82" width="18" height="24" rx="5" fill="#E5E5E0" />
      <rect x="82" y="68" width="18" height="38" rx="5" fill="#D4D4D8" />
      <rect x="110" y="54" width="18" height="52" rx="5" fill="#171717" />
      <rect x="138" y="36" width="18" height="70" rx="5" fill="#F5C400" />

      {/* Trend arrow */}
      <path
        d="M54 74L88 58L118 46L154 26"
        stroke="#171717"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M146 25L155 25.5L152 34"
        stroke="#171717"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Floating gold coin emblem */}
      <circle cx="182" cy="36" r="14" fill="#F5C400" stroke="#171717" strokeWidth="1.8" />
      <path
        d="M182 30V42M176 36H188"
        stroke="#171717"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EmptyCalendarIllustration({ className = 'w-40 h-28' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 132"
      fill="none"
      className={className}
      role="img"
      aria-label="Ilustração de calendário financeiro"
    >
      <rect x="36" y="24" width="128" height="90" rx="14" fill="#FFFFFF" stroke="#171717" strokeWidth="1.8" />
      <path d="M36 46H164" stroke="#171717" strokeWidth="1.6" />
      <rect x="37" y="25" width="126" height="20" rx="12" fill="#171717" />
      <rect x="37" y="35" width="126" height="10" fill="#171717" />
      {/* Rings */}
      <rect x="64" y="14" width="7" height="18" rx="3.5" fill="#F5C400" stroke="#171717" strokeWidth="1.5" />
      <rect x="129" y="14" width="7" height="18" rx="3.5" fill="#F5C400" stroke="#171717" strokeWidth="1.5" />

      {/* Calendar slots */}
      <rect x="52" y="58" width="18" height="14" rx="4" fill="#F6F6F3" />
      <rect x="78" y="58" width="18" height="14" rx="4" fill="#F6F6F3" />
      <rect x="104" y="58" width="18" height="14" rx="4" fill="#F5C400" />
      <rect x="130" y="58" width="18" height="14" rx="4" fill="#F6F6F3" />

      <rect x="52" y="80" width="18" height="14" rx="4" fill="#F6F6F3" />
      <rect x="78" y="80" width="18" height="14" rx="4" fill="#171717" />
      <rect x="104" y="80" width="18" height="14" rx="4" fill="#F6F6F3" />
      <rect x="130" y="80" width="18" height="14" rx="4" fill="#F6F6F3" />
      {/* Check inside dark slot */}
      <path
        d="M83 87L86 90L92 84"
        stroke="#F5C400"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EmptyGoalIllustration({ className = 'w-40 h-28' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 132"
      fill="none"
      className={className}
      role="img"
      aria-label="Ilustração de metas financeiras"
    >
      <circle cx="100" cy="68" r="44" fill="#F6F6F3" stroke="#E5E5E0" strokeWidth="1.5" />
      <circle cx="100" cy="68" r="30" fill="#FFFFFF" stroke="#171717" strokeWidth="1.6" />
      <circle cx="100" cy="68" r="16" fill="#F5C400" />
      <circle cx="100" cy="68" r="5" fill="#171717" />
      {/* Arrow hitting target */}
      <path
        d="M148 22L105 63"
        stroke="#171717"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M138 22H148V32"
        stroke="#171717"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EmptyHistoryIllustration({ className = 'w-40 h-28' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 132"
      fill="none"
      className={className}
      role="img"
      aria-label="Ilustração de extrato financeiro"
    >
      <rect x="44" y="18" width="112" height="96" rx="14" fill="#FFFFFF" stroke="#171717" strokeWidth="1.8" />
      <rect x="60" y="34" width="44" height="7" rx="3.5" fill="#171717" />
      <rect x="122" y="34" width="20" height="7" rx="3.5" fill="#F5C400" />

      <line x1="60" y1="54" x2="142" y2="54" stroke="#E5E5E0" strokeWidth="1.2" />
      <rect x="60" y="64" width="54" height="6" rx="3" fill="#D4D4D8" />
      <rect x="126" y="64" width="16" height="6" rx="3" fill="#E5E5E0" />

      <rect x="60" y="80" width="42" height="6" rx="3" fill="#D4D4D8" />
      <rect x="122" y="80" width="20" height="6" rx="3" fill="#E5E5E0" />

      <rect x="60" y="96" width="48" height="6" rx="3" fill="#D4D4D8" />
      <rect x="126" y="96" width="16" height="6" rx="3" fill="#F5C400" />
    </svg>
  );
}

export function EmptyReportIllustration({ className = 'w-40 h-28' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 132"
      fill="none"
      className={className}
      role="img"
      aria-label="Ilustração de relatórios financeiros"
    >
      <rect x="28" y="20" width="144" height="92" rx="14" fill="#FFFFFF" stroke="#171717" strokeWidth="1.8" />
      <path
        d="M46 90C64 88 70 68 88 70C106 72 114 48 134 50C144 51 150 40 156 36"
        stroke="#171717"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="88" cy="70" r="4" fill="#F5C400" stroke="#171717" strokeWidth="1.5" />
      <circle cx="134" cy="50" r="4" fill="#F5C400" stroke="#171717" strokeWidth="1.5" />
      <circle cx="156" cy="36" r="4.5" fill="#F5C400" stroke="#171717" strokeWidth="1.5" />
      <line x1="46" y1="96" x2="156" y2="96" stroke="#E5E5E0" strokeWidth="1.4" />
    </svg>
  );
}
