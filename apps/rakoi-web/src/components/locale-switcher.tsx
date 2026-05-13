import { ChevronDown } from "lucide-react";
import { useLocale, AVAILABLE_LOCALES } from "@rakoi/i18n";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "@rakoi/web-ui";

export function LocaleSwitcherCompact() {
  const { locale, setLocale } = useLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-fg-secondary hover:text-fg transition-colors outline-none cursor-pointer" />
        }
      >
        {locale.toUpperCase()}
        <ChevronDown className="size-3 shrink-0 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {AVAILABLE_LOCALES.map((l) => (
          <DropdownMenuItem
            key={l}
            onClick={() => setLocale(l)}
            className={locale === l ? "text-accent font-semibold" : ""}
          >
            {l.toUpperCase()}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
