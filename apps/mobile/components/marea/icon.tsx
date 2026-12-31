import type { LucideIcon } from "lucide-react-native";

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
