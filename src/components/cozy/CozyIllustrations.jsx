import React from 'react';

/**
 * Luma Leaf Brand Mark — Two overlapping curved leaves (forest green & warm yellow)
 */
export function LumaLogoMark({ className = 'w-9 h-9' }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {/* Back yellow-amber leaf */}
      <path
        d="M9 30C9 17 17 9 30 9C30 22 22 30 9 30Z"
        fill="#FFD84D"
      />
      {/* Front forest-teal leaf */}
      <path
        d="M11 31C11 19 18 11 29 10C26 21 19 29 11 31Z"
        fill="#285A47"
      />
      {/* Soft sage highlight */}
      <path
        d="M14 27C17 21 21 16 26 13"
        stroke="#D8EBD7"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Sidebar Bottom-Left Botanical Foliage Decoration
 */
export function SidebarBotanicalCorner({ className = 'w-44 h-44' }) {
  return (
    <svg viewBox="0 0 200 180" fill="none" className={className} aria-hidden="true">
      {/* Soft rolling sage hill */}
      <path
        d="M0 135C45 122 95 138 145 162C165 170 185 175 200 180H0V135Z"
        fill="#D8EBD7"
        fillOpacity="0.6"
      />
      <path
        d="M0 152C40 144 80 155 124 180H0V152Z"
        fill="#B5DAB4"
        fillOpacity="0.45"
      />
      {/* Botanical leaves */}
      <path d="M18 176C22 142 38 118 56 102" stroke="#498A6C" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="32" cy="132" rx="14" ry="7" transform="rotate(-48 32 132)" fill="#7EB485" />
      <ellipse cx="48" cy="142" rx="13" ry="6.5" transform="rotate(14 48 142)" fill="#498A6C" />
      <ellipse cx="52" cy="112" rx="12" ry="6" transform="rotate(-32 52 112)" fill="#A3CFA7" />
      <path d="M62 178C68 154 84 136 102 128" stroke="#498A6C" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="82" cy="144" rx="12" ry="6" transform="rotate(-24 82 144)" fill="#8AC08E" />
      <ellipse cx="94" cy="158" rx="11" ry="5.5" transform="rotate(18 94 158)" fill="#5E9B6E" />
      <circle cx="72" cy="122" r="3" fill="#FFD84D" opacity="0.8" />
    </svg>
  );
}

/**
 * Fallback Vector Learning Scene (also renders smoothly while PNG loads)
 */
export function LumaHeroIllustration({ className = 'w-full h-auto' }) {
  return (
    <svg viewBox="0 0 380 240" fill="none" className={className} aria-hidden="true">
      <rect width="380" height="240" fill="#F6EBDC" />
      <circle cx="290" cy="60" r="46" fill="#FFD84D" fillOpacity="0.45" />
      <circle cx="290" cy="60" r="24" fill="#FFD84D" />
      <rect x="24" y="176" width="332" height="22" rx="10" fill="#E3C7A4" />
      {/* Potted Plant */}
      <path d="M52 150H82L77 176H57L52 150Z" fill="#285A47" />
      <ellipse cx="58" cy="126" rx="11" ry="18" transform="rotate(-20 58 126)" fill="#498A6C" />
      <ellipse cx="75" cy="126" rx="11" ry="18" transform="rotate(20 75 126)" fill="#7EB485" />
      {/* Smiling Child Silhouette */}
      <circle cx="182" cy="96" r="32" fill="#F2B893" />
      <path d="M150 92C152 64 176 54 198 62C212 67 216 82 214 96C202 82 168 82 150 92Z" fill="#3D2B24" />
      <path d="M148 94C144 74 160 56 182 56C204 56 220 74 216 94" stroke="#202344" strokeWidth="6" strokeLinecap="round" />
      <rect x="142" y="84" width="11" height="22" rx="5" fill="#202344" />
      <rect x="211" y="84" width="11" height="22" rx="5" fill="#202344" />
      <path d="M150 176C150 144 166 130 182 130C198 130 214 144 214 176H150Z" fill="#FFD84D" />
      {/* Laptop */}
      <path d="M198 138H264L254 176H188L198 138Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="2" />
      {/* Pencils Cup */}
      <rect x="308" y="146" width="24" height="30" rx="5" fill="#FFFFFF" stroke="#D7CCB9" strokeWidth="2" />
      <rect x="313" y="128" width="4" height="18" rx="2" fill="#FF5C7A" />
      <rect x="320" y="124" width="4" height="22" rx="2" fill="#285A47" />
      <rect x="326" y="130" width="4" height="16" rx="2" fill="#FFD84D" />
    </svg>
  );
}

/* =====================================================================
   8 PLAYFUL CARD ILLUSTRATIONS (Clean, dimensional storybook artwork)
   ===================================================================== */

export function QuickTapMotif({ className = 'w-20 h-20' }) {
  return (
    <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
      {/* Playful 3D-style Puzzle & Spark Targets */}
      <path
        d="M20 34C20 30.7 22.7 28 26 28H33C33 24.5 35.8 22 39 22C42.2 22 45 24.5 45 28H50C53.3 28 56 30.7 56 34V41C59.5 41 62 43.8 62 47C62 50.2 59.5 53 56 53V58C56 61.3 53.3 64 50 64H26C22.7 64 20 61.3 20 58V34Z"
        fill="#A985F7"
      />
      <path
        d="M48 48C48 45.2 50.2 43 53 43H69C71.8 43 74 45.2 74 48V64C74 66.8 71.8 69 69 69H53C50.2 69 48 66.8 48 64V48Z"
        fill="#FFD84D"
        transform="rotate(-10 61 56)"
      />
      <circle cx="66" cy="28" r="7" fill="#FF5C7A" />
    </svg>
  );
}

export function GoNoGoMotif({ className = 'w-24 h-16' }) {
  return (
    <svg viewBox="0 0 112 68" fill="none" className={className} aria-hidden="true">
      <circle cx="34" cy="34" r="24" fill="#285A47" />
      <circle cx="34" cy="34" r="18" fill="#498A6C" />
      <path d="M25 34.5L31.5 41L43.5 28" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="78" cy="34" r="24" fill="#FF5C7A" />
      <circle cx="78" cy="34" r="18" fill="#FF7B93" />
      <rect x="68" y="31" width="20" height="6" rx="3" fill="#FFFFFF" />
    </svg>
  );
}

export function PatternSequenceMotif({ className = 'w-24 h-20' }) {
  return (
    <svg viewBox="0 0 108 88" fill="none" className={className} aria-hidden="true">
      {/* Wooden & pastel stacking blocks */}
      <rect x="18" y="44" width="38" height="28" rx="6" fill="#F2C88B" />
      <path d="M29 72V58C29 53.5 32.5 50 37 50C41.5 50 45 53.5 45 58V72H29Z" fill="#B68B55" fillOpacity="0.45" />
      <rect x="58" y="42" width="30" height="30" rx="6" fill="#FF6F61" />
      <path d="M40 16L58 44H22L40 16Z" fill="#2E9D78" />
    </svg>
  );
}

export function MemoryMatchMotif({ className = 'w-24 h-20' }) {
  return (
    <svg viewBox="0 0 108 84" fill="none" className={className} aria-hidden="true">
      <rect x="12" y="18" width="38" height="48" rx="9" transform="rotate(-10 12 18)" fill="#E9DFFF" stroke="#FFFFFF" strokeWidth="3" />
      <rect x="56" y="14" width="38" height="48" rx="9" transform="rotate(10 56 14)" fill="#D8EBD7" stroke="#FFFFFF" strokeWidth="3" />
      <rect x="33" y="14" width="42" height="54" rx="10" fill="#FFFDF9" stroke="#F0E2D2" strokeWidth="2.5" />
      {/* Butterfly emblem */}
      <ellipse cx="47" cy="36" rx="7" ry="10" transform="rotate(-22 47 36)" fill="#FFD84D" />
      <ellipse cx="61" cy="36" rx="7" ry="10" transform="rotate(22 61 36)" fill="#FFD84D" />
      <ellipse cx="48" cy="46" rx="5" ry="7" transform="rotate(18 48 46)" fill="#F5C428" />
      <ellipse cx="60" cy="46" rx="5" ry="7" transform="rotate(-18 60 46)" fill="#F5C428" />
      <rect x="52.5" y="30" width="3" height="22" rx="1.5" fill="#202344" />
    </svg>
  );
}

export function FocusTimerMotif({ className = 'w-24 h-20' }) {
  return (
    <svg viewBox="0 0 104 88" fill="none" className={className} aria-hidden="true">
      {/* Bullseye target with arrow (matches Card 1 visual in screenshot) */}
      <circle cx="48" cy="46" r="30" fill="#E84A4A" />
      <circle cx="48" cy="46" r="22" fill="#FFFFFF" />
      <circle cx="48" cy="46" r="14" fill="#E84A4A" />
      <circle cx="48" cy="46" r="6.5" fill="#FFFFFF" />
      {/* Wooden arrow */}
      <path d="M50 44L78 18" stroke="#8C5A3C" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M74 14L84 12L80 22L74 14Z" fill="#F5C428" />
      <circle cx="48" cy="46" r="3" fill="#202344" />
    </svg>
  );
}

export function TrailTrackerMotif({ className = 'w-20 h-20' }) {
  return (
    <svg viewBox="0 0 84 84" fill="none" className={className} aria-hidden="true">
      <path d="M14 60C26 44 40 48 52 28" stroke="#285A47" strokeWidth="3" strokeDasharray="5 5" strokeLinecap="round" />
      <circle cx="18" cy="56" r="6" fill="#FF5C7A" />
      <circle cx="50" cy="28" r="15" fill="#DCEFFD" stroke="#202344" strokeWidth="2.8" />
      <path d="M61 39L72 50" stroke="#202344" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

export function RuleSwitchMotif({ className = 'w-20 h-20' }) {
  return (
    <svg viewBox="0 0 84 84" fill="none" className={className} aria-hidden="true">
      <rect x="12" y="16" width="24" height="24" rx="7" fill="#D8EBD7" stroke="#202344" strokeWidth="2.5" />
      <circle cx="60" cy="56" r="13" fill="#FFD84D" stroke="#202344" strokeWidth="2.5" />
      <path d="M44 26H60V36M40 58H24V48" stroke="#202344" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CalmMazeMotif({ className = 'w-20 h-20' }) {
  return (
    <svg viewBox="0 0 84 84" fill="none" className={className} aria-hidden="true">
      <rect x="12" y="14" width="60" height="56" rx="14" fill="#FFFFFF" stroke="#202344" strokeWidth="2.5" />
      <path d="M24 54V32H42V48H60V26" stroke="#285A47" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="54" r="5" fill="#DCEFFD" stroke="#202344" strokeWidth="2" />
      <circle cx="60" cy="26" r="5.5" fill="#FF5C7A" />
    </svg>
  );
}

export function getGameMotifComponent(gameId) {
  const map = {
    quickTap: QuickTapMotif,
    goNoGo: GoNoGoMotif,
    patternSequence: PatternSequenceMotif,
    memoryMatch: MemoryMatchMotif,
    focusTimer: FocusTimerMotif,
    trailTracker: TrailTrackerMotif,
    ruleSwitch: RuleSwitchMotif,
    calmMaze: CalmMazeMotif
  };
  return map[gameId] || QuickTapMotif;
}
