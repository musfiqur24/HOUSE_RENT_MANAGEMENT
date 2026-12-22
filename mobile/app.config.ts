import type { ExpoConfig } from "expo/config";

/**
 * The API origin is public (never a secret). Set EXPO_PUBLIC_API_URL for
 * emulator (http://10.0.2.2:3000), LAN (http://192.168.x.x:3000) or production.
 */
const APP_ORIGIN = process.env.EXPO_PUBLIC_APP_URL || "https://rent.example.com";
const host = APP_ORIGIN.replace(/^https?:\/\//, "").replace(/\/.*$/, "");

const config: ExpoConfig = {
  name: "Rent Portal",
  slug: "rent-portal",
  version: "1.0.0",
  orientation: "portrait",
  scheme: "rentapp",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  assetBundlePatterns: ["**/*"],
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.homerental.app",
    associatedDomains: [`applinks:${host}`],
    infoPlist: {
      NSFaceIDUsageDescription: "Unlock Rent Portal with Face ID.",
      NSCameraUsageDescription: "Attach a photo of your payment receipt.",
      NSPhotoLibraryUsageDescription: "Attach a screenshot of your payment.",
    },
  },
  android: {
    package: "com.homerental.app",
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#16795c",
    },
    permissions: ["POST_NOTIFICATIONS", "USE_BIOMETRIC", "USE_FINGERPRINT", "CAMERA", "READ_MEDIA_IMAGES"],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  web: { bundler: "metro", favicon: "./assets/favicon.png" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-localization",
    "expo-notifications",
    [
      "expo-splash-screen",
      { image: "./assets/splash.png", backgroundColor: "#16795c", imageWidth: 220 },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: {
    appOrigin: APP_ORIGIN,
    eas: { projectId: process.env.EAS_PROJECT_ID || "" },
  },
};

export default config;
