// apps/rakoi-web/src/components/settlements/view-mode-dropdown.tsx
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@rakoi/web-ui";
import type { ViewMode } from "./use-view-mode";

export function ViewModeDropdown({
  mode,
  detailedCount,
  optimizedCount,
  onChange,
}: {
  mode: ViewMode;
  detailedCount: number;
  optimizedCount: number;
  onChange: (next: ViewMode) => void;
}) {
  return (
    <Select value={mode} onValueChange={(v) => onChange(v as ViewMode)}>
      <SelectTrigger className="w-auto h-8 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="detailed">
          Detailed ({detailedCount} debt{detailedCount !== 1 ? "s" : ""})
        </SelectItem>
        <SelectItem value="optimized">
          Optimized ({optimizedCount} payment{optimizedCount !== 1 ? "s" : ""})
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
