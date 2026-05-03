import { createServerFn } from "@tanstack/react-start";
import { setCookie } from "@tanstack/react-start/server";
import { z } from "zod";

const THEME_KEY = "rakoi:theme";
const themeSchema = z.enum(["light", "dark"]);

export const setTheme = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => themeSchema.parse(input))
  .handler(async ({ data }) => {
    setCookie(THEME_KEY, data);
  });
