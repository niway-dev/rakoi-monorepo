export interface MemberColor {
  /** Lower-case 6-digit hex (e.g. "#60a5fa") for inline tints (border, ring on cards). */
  hex: string;
  /** Tailwind utility classes derived from the same palette entry. */
  tw: {
    /** e.g. "text-blue-400" */
    text: string;
    /** e.g. "bg-blue-400/15" — translucent background for selected/highlighted cells. */
    bg: string;
    /** e.g. "border-blue-400/40" — used on the VIEWING panel border. */
    border: string;
    /** e.g. "ring-blue-400/40" */
    ring: string;
  };
}

export const MEMBER_COLOR_PALETTE: ReadonlyArray<MemberColor> = [
  {
    hex: "#60a5fa",
    tw: {
      text: "text-blue-400",
      bg: "bg-blue-400/15",
      border: "border-blue-400/40",
      ring: "ring-blue-400/40",
    },
  },
  {
    hex: "#a78bfa",
    tw: {
      text: "text-violet-400",
      bg: "bg-violet-400/15",
      border: "border-violet-400/40",
      ring: "ring-violet-400/40",
    },
  },
  {
    hex: "#34d399",
    tw: {
      text: "text-emerald-400",
      bg: "bg-emerald-400/15",
      border: "border-emerald-400/40",
      ring: "ring-emerald-400/40",
    },
  },
  {
    hex: "#fbbf24",
    tw: {
      text: "text-amber-400",
      bg: "bg-amber-400/15",
      border: "border-amber-400/40",
      ring: "ring-amber-400/40",
    },
  },
  {
    hex: "#f472b6",
    tw: {
      text: "text-pink-400",
      bg: "bg-pink-400/15",
      border: "border-pink-400/40",
      ring: "ring-pink-400/40",
    },
  },
  {
    hex: "#22d3ee",
    tw: {
      text: "text-cyan-400",
      bg: "bg-cyan-400/15",
      border: "border-cyan-400/40",
      ring: "ring-cyan-400/40",
    },
  },
  {
    hex: "#a3e635",
    tw: {
      text: "text-lime-400",
      bg: "bg-lime-400/15",
      border: "border-lime-400/40",
      ring: "ring-lime-400/40",
    },
  },
  {
    hex: "#e879f9",
    tw: {
      text: "text-fuchsia-400",
      bg: "bg-fuchsia-400/15",
      border: "border-fuchsia-400/40",
      ring: "ring-fuchsia-400/40",
    },
  },
];

/**
 * Deterministically map a memberId to a palette entry.
 * Same `memberId` → same color across sessions and devices.
 */
export function getMemberColor(memberId: string): MemberColor {
  let hash = 0;
  for (let i = 0; i < memberId.length; i++) {
    hash = (hash * 31 + memberId.charCodeAt(i)) >>> 0;
  }
  const index = hash % MEMBER_COLOR_PALETTE.length;
  return MEMBER_COLOR_PALETTE[index]!;
}
