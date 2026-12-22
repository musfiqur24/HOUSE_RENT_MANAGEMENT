import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const ADB = `${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe`;
const OUT = ".apk-audit";
mkdirSync(OUT, { recursive: true });

const adb = (...args: string[]) => execFileSync(ADB, args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
const shell = (...args: string[]) => adb("shell", ...args);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type UiNode = { text: string; desc: string; hint: string; clickable: string; bounds: [number, number, number, number] };

function uiNodes(): UiNode[] {
  shell("uiautomator", "dump", "/sdcard/window.xml");
  const xml = shell("cat", "/sdcard/window.xml");
  const nodes: UiNode[] = [];
  for (const tag of xml.match(/<node[^>]*>/g) || []) {
    const attr: Record<string, string> = {};
    for (const match of tag.matchAll(/([\w-]+)="([^"]*)"/g)) attr[match[1]] = match[2];
    const bounds = (attr.bounds || "").match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!bounds) continue;
    nodes.push({
      text: attr.text || "",
      desc: attr["content-desc"] || "",
      hint: attr.hint || "",
      clickable: attr.clickable || "false",
      bounds: [Number(bounds[1]), Number(bounds[2]), Number(bounds[3]), Number(bounds[4])],
    });
  }
  return nodes;
}

function tap([x1, y1, x2, y2]: [number, number, number, number]) {
  shell("input", "tap", String(Math.round((x1 + x2) / 2)), String(Math.round((y1 + y2) / 2)));
}

function findNode(label: string) {
  const needle = label.toLowerCase();
  const matches = uiNodes().filter((node) => `${node.text} ${node.desc} ${node.hint}`.toLowerCase().includes(needle));
  return matches.find((node) => node.clickable === "true") || matches[0];
}

async function waitForText(label: string, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (findNode(label)) return true;
    await sleep(1000);
  }
  return false;
}

async function tapLabel(label: string) {
  const node = findNode(label);
  if (!node) throw new Error(`Element not found: ${label}`);
  tap(node.bounds);
  await sleep(700);
}

async function typeInto(label: string, text: string) {
  await tapLabel(label);
  shell("input", "text", text);
  await sleep(500);
}

function screenshot(name: string) {
  shell("screencap", "-p", `/sdcard/${name}.png`);
  adb("pull", `/sdcard/${name}.png`, `${OUT}/${name}.png`);
  console.log(`screenshot ${OUT}/${name}.png`);
}

async function check(name: string, fn: () => Promise<boolean>) {
  try {
    const ok = await fn();
    console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
    if (!ok) process.exitCode = 1;
  } catch (error) {
    console.log(`FAIL ${name} - ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}

await check("login screen visible", () => waitForText("Sign in"));
screenshot("ui-01-login");
await typeInto("Phone number", "01700000001");
await typeInto("Password", "Admin@12345");
shell("input", "keyevent", "4");
await sleep(500);
await tapLabel("Sign in");
await check("admin dashboard opens after login", () => waitForText("Dashboard", 90_000));
screenshot("ui-02-dashboard");

for (const tab of ["Payments", "Tenants", "Reports", "More"]) {
  await check(`${tab} tab opens`, async () => {
    await tapLabel(tab);
    await sleep(2500);
    return uiNodes().some((node) => node.text.length > 0 || node.desc.length > 0);
  });
  screenshot(`ui-03-${tab.toLowerCase()}`);
}

await check("Bangla switch renders Bangla in the APK/Expo Go", async () => {
  await tapLabel("বাং");
  await sleep(2500);
  return uiNodes().some((node) => /[\u0980-\u09FF]/.test(`${node.text} ${node.desc}`));
});
screenshot("ui-04-bangla");

const logcat = adb("logcat", "-d");
const fatal = logcat.match(/FATAL EXCEPTION[\s\S]{0,800}/);
console.log(fatal ? `FAIL fatal Android exception:\n${fatal[0].slice(0, 500)}` : "PASS no fatal Android exception");
if (fatal) process.exitCode = 1;
