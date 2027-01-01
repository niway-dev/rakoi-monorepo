export interface MemberColor {
  /** Lower-case 6-digit hex (e.g. "#60a5fa") for inline tints (border, ring on cards). */
  hex: string;
}

export const MEMBER_COLOR_PALETTE: ReadonlyArray<MemberColor> = [
  { hex: "#60a5fa" },
  { hex: "#a78bfa" },
  { hex: "#34d399" },
  { hex: "#fbbf24" },
  { hex: "#f472b6" },
  { hex: "#22d3ee" },
  { hex: "#a3e635" },
  { hex: "#e879f9" },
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
