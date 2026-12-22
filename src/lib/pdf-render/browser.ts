import { chromium, type Browser } from "playwright-core";
import { env } from "@/lib/env";

let browserPromise: Promise<Browser> | null = null;

function launchOptions() {
  if (env.CHROMIUM_PATH) return { executablePath: env.CHROMIUM_PATH };
  const channel = env.CHROMIUM_CHANNEL || (process.platform === "win32" ? "msedge" : "chrome");
  return { channel };
}

/** Reuses one headless browser for the process; restarts it after a crash. */
export async function getPdfBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = chromium
      .launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"], ...launchOptions() })
      .catch((error) => {
        browserPromise = null;
        console.error("[pdf] could not launch Chromium. Set CHROMIUM_PATH or install Chrome/Edge.", error);
        throw error;
      });
  }
  try {
    const browser = await browserPromise;
    if (!browser.isConnected()) {
      browserPromise = null;
      return getPdfBrowser();
    }
    return browser;
  } catch (error) {
    browserPromise = null;
    throw error;
  }
}

// At most two concurrent Chromium renders; the rest queue.
const MAX_CONCURRENT = 2;
let active = 0;
const waiting: Array<() => void> = [];

export async function acquireSlot() {
  if (active < MAX_CONCURRENT) {
    active += 1;
    return;
  }
  await new Promise<void>((resolve) => waiting.push(resolve));
  active += 1;
}

export function releaseSlot() {
  active = Math.max(0, active - 1);
  waiting.shift()?.();
}
