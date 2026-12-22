import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useAuthStore } from "./auth";
import { env } from "./env";

/**
 * Downloads an authenticated PDF (bearer header, never a token in the URL)
 * and opens the native share sheet.
 */
export async function downloadAndSharePdf(path: string, filename: string) {
  const { accessToken } = useAuthStore.getState();
  const target = `${FileSystem.cacheDirectory}${filename}`;
  const result = await FileSystem.downloadAsync(`${env.apiUrl}${path}`, target, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (result.status !== 200) throw new Error(`PDF download failed (${result.status})`);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(result.uri, { mimeType: "application/pdf", dialogTitle: filename });
  }
  return result.uri;
}
