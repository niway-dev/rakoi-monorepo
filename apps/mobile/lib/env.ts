import { z } from "zod";

const envSchema = z.object({
  EXPO_PUBLIC_API_URL: z.url("EXPO_PUBLIC_API_URL must be a valid URL"),
});

// Name each variable explicitly: Expo only inlines literal `process.env.NAME`
// reads, so passing the whole `process.env` leaves it undefined in release builds.
export const env = envSchema.parse({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
});
