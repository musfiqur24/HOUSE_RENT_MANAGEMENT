import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ADB = `${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe`;
const OUT = ".apk-audit";
mkdirSync(OUT, { recursive: true });

function adb(...args: string[]) {
  return execFileSync(ADB, args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
}
function shell(...args: string[]) {
  return adb("shell", ...args);
}
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type UiNode = { text: string; desc: string; bounds: [number, number, number, number]; clickable: string; cls: string; hint: string };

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
      cls: attr.class || "",
      bounds: [Number(bounds[1]), Number(bounds[2]), Number(bounds[3]), Number(bounds[4])],
    });
  }
  return nodes;
}

function tapBounds([x1, y1, x2, y2]: [number, number, number, number]) {
  shell("input", "tap", String(Math.round((x1 + x2) / 2)), String(Math.round((y1 + y2) / 2)));
}

function findNode(nodes: UiNode[], label: string) {
  const needle = label.toLowerCase();
  const matches = nodes.filter((node) => `${node.text} ${node.desc} ${node.hint}`.toLowerCase().includes(needle));
  return matches.find((node) => node.clickable === "true") || matches[0];
}

async function waitForText(label: string, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const node = findNode(uiNodes(), label);
    if (node) return node;
    await sleep(1000);
  }
  throw new Error(`Timed out waiting for "${label}"`);
}

async function tapLabel(label: string) {
  const node = await waitForText(label);
  tapBounds(node.bounds);
  await sleep(600);
}

async function typeInto(label: string, text: string) {
  await tapLabel(label);
  shell("input", "text", text);
  await sleep(400);
}

function screenshot(name: string) {
  shell("screencap", "-p", `/sdcard/${name}.png`);
  adb("pull", `/sdcard/${name}.png`, `${OUT}/${name}.png`);
  console.log(`screenshot ${OUT}/${name}.png`);
}

function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " - " + detail : ""}`);
  if (!ok) process.exitCode = 1;
}

async function main() {
  console.log("launching app…");
  shell("am", "start", "-n", "com.homerental.app/.MainActivity");
  await sleep(6000);
  await waitForText("Sign in", 60_000);
  screenshot("01-login");
  check("login screen renders", true);

  await typeInto("Phone number", "01700000001");
  await typeInto("Password", "Admin@12345");
  shell("input", "keyevent", "4"); // hide keyboard
  await sleep(500);
  await tapLabel("Sign in");
  await waitForText("Dashboard", 90_000);
  screenshot("02-dashboard");
  check("admin dashboard renders", true);

  for (const tab of ["Payments", "Tenants", "Reports", "More"]) {
    await tapLabel(tab);
    await sleep(2500);
    screenshot(`03-${tab.toLowerCase()}`);
    check(`${tab} tab opens`, true);
  }

  await tapLabel("বাং");
  await sleep(2500);
  const nodes = uiNodes();
  const bangla = nodes.some((node) => /[\u0980-\u09FF]/.test(`${node.text} ${node.desc}`));
  screenshot("04-bangla");
  check("Bangla language switch works in the APK", bangla);

  const logcat = adb("logcat", "-d");
  const fatal = logcat.match(/FATAL EXCEPTION[\s\S]{0,600}/);
  check("no fatal Android exception", !fatal, fatal ? fatal[0].slice(0, 300) : "");
}

main()
  .catch((error) => {
    console.error("APK smoke failed:", error?.message || error);
    try {
      screenshot("99-failure");
      const logcat = adb("logcat", "-d");
      const fatal = logcat.match(/FATAL EXCEPTION[\s\S]{0,1200}/);
      if (fatal) console.error(fatal[0]);
      writeFileSync(`${OUT}/failure-logcat.txt`, logcat.slice(-20_000));
    } catch {}
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      readFileSync(`${OUT}/failure-logcat.txt`);
    } catch {}
  });
