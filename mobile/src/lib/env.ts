import Constants from "expo-constants";
import { z } from "zod";

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;

/** Validated at startup. Only EXPO_PUBLIC_* / app config extras - never secrets. */
const envSchema = z.object({
  apiUrl: z.string().url(),
  appUrl: z.string().url(),
});

export const env = envSchema.parse({
  apiUrl: process.env.EXPO_PUBLIC_API_URL || "http://10.0.2.2:3000",
  appUrl: process.env.EXPO_PUBLIC_APP_URL || extra.appOrigin || "https://rent.example.com",
});
