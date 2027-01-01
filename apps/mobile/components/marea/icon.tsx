import { createLucideIcon } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

/** The two-person icon of the design. Newer Lucide versions draw `Users` differently. */
export const People = createLucideIcon("People", [
  ["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", key: "body" }],
  ["path", { d: "M16 3.128a4 4 0 0 1 0 7.744", key: "head-behind" }],
  ["path", { d: "M22 21v-2a4 4 0 0 0-3-3.87", key: "body-behind" }],
  ["circle", { cx: "9", cy: "7", r: "4", key: "head" }],
]);

/** Lucide at the weight the design uses. */
export function Icon({
  icon: Lucide,
  size = 18,
  color,
}: {
  icon: LucideIcon;
  size?: number;
  color: string;
}) {
  return <Lucide size={size} color={color} strokeWidth={1.75} />;
}
