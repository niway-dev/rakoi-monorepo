import { createContext, use, useState } from "react";
import type { ReactNode } from "react";
import { useColorScheme } from "react-native";

import { marea } from "@/constants/marea";
import type { MareaColors } from "@/constants/marea";
import { storage } from "@/lib/storage";
import { parseThemePreference, resolveScheme } from "@/lib/theme-preference";
import type { Scheme, ThemePreference } from "@/lib/theme-preference";

const STORAGE_KEY = "rakoi.theme";

interface MareaTheme {
  colors: MareaColors;
  scheme: Scheme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

const MareaContext = createContext<MareaTheme | null>(null);

export function MareaProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreference] = useState(() =>
    parseThemePreference(storage.get(STORAGE_KEY)),
  );
  const scheme = resolveScheme(preference, system);

  return (
    <MareaContext
      value={{
        colors: marea[scheme],
        scheme,
        preference,
        setPreference: (next) => {
          setPreference(next);
          storage.set(STORAGE_KEY, next);
        },
      }}
    >
      {children}
    </MareaContext>
  );
}

export function useMarea(): MareaTheme {
  const theme = use(MareaContext);
  if (!theme) throw new Error("useMarea needs a MareaProvider above it");
  return theme;
}
