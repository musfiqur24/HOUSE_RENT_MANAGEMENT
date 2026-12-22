import * as LocalAuthentication from "expo-local-authentication";
import { cache } from "./storage";

const BIOMETRIC_KEY = "rent.biometricEnabled";

export async function isBiometricEnabled() {
  return (await cache.get<boolean>(BIOMETRIC_KEY)) === true;
}

export async function setBiometricEnabled(enabled: boolean) {
  await cache.set(BIOMETRIC_KEY, enabled);
}

/** Convenience unlock only; the server session remains the source of truth. */
export async function authenticateBiometric() {
  const compatible = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  if (!compatible || !enrolled) return false;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: "Unlock Rent Portal",
    fallbackLabel: "Use password",
  });
  return result.success;
}
