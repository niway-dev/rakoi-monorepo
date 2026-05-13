import { Search } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";

export type GroupsSearchProps = {
  value: string;
  onChange: (next: string) => void;
};

export function GroupsSearch({ value, onChange }: GroupsSearchProps) {
  const t = useTranslations("groups");
  return (
    <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-surface/50">
      <Search className="size-3.5 text-fg-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("search.placeholder")}
        className="bg-transparent border-none outline-none text-fg text-xs flex-1 font-sans placeholder:text-fg-muted"
      />
      <kbd className="text-[10px] px-1.5 py-px border border-border rounded text-fg-muted font-mono">
        ⌘K
      </kbd>
    </label>
  );
}
