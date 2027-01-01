/**
 * Colour tokens of Marea, the mobile look. Two rules hold it together: cyan
 * fills only the card with the number (and the main button of a screen), and
 * violet appears only as a small wink.
 */
const brand = {
  cyan: "#32D3EE",
  cyanDeep: "#14AECB",
  /** Text and icons on top of cyan, in both schemes. */
  ink: "#04141B",
  wink: "#6C2BFF",
};

export const marea = {
  light: {
    ...brand,
    winkText: "#6C2BFF",
    page: "#F5FCFE",
    card: "#FFFFFF",
    secondary: "#E3F0F4",
    segment: "#FFFFFF",
    pressed: "#D3EDF4",
    text: "#0B1F2A",
    text2: "#51636C",
    accentText: "#0B5F73",
    accentQuiet: "#DDF3F9",
    borderSubtle: "#CFE3E9",
    borderStrong: "#9DB9C3",
    borderAccent: "#0B7C95",
    danger: "#CE2C31",
    veil: "rgba(4,20,27,0.5)",
  },
  dark: {
    ...brand,
    winkText: "#A98BFF",
    page: "#07080B",
    card: "#0F1217",
    secondary: "#171B21",
    segment: "#2C343C",
    pressed: "#133740",
    text: "#F2F7F9",
    text2: "#98A5AD",
    accentText: "#6FE3F5",
    accentQuiet: "#0D272E",
    borderSubtle: "#20262D",
    borderStrong: "#3B454E",
    borderAccent: "#32D3EE",
    danger: "#FF6369",
    veil: "rgba(0,0,0,0.66)",
  },
};

export type MareaColors = (typeof marea)["light"];

/** Android ignores `fontWeight` on a custom font, so each weight is a family. */
export const fonts = {
  400: "Geist_400Regular",
  500: "Geist_500Medium",
  600: "Geist_600SemiBold",
  700: "Geist_700Bold",
} as const;

export type FontWeight = keyof typeof fonts;
