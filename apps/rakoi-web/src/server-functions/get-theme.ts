import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { z } from "zod";

const THEME_KEY = "rakoi:theme";
const themeSchema = z.enum(["light", "dark"]);
export type Theme = z.infer<typeof themeSchema>;

export const getTheme = createServerFn({ method: "GET" }).handler(async () => {
  const raw = getCookie(THEME_KEY);
  const parsed = themeSchema.safeParse(raw);
  return parsed.success ? parsed.data : "dark";
});
