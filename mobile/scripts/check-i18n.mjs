import { readFileSync } from "node:fs";

/** Fails when en.json and bn.json do not have exactly the same keys. */
const flatten = (value, prefix = "") =>
  Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child && typeof child === "object" && !Array.isArray(child) ? flatten(child, path) : [path];
  });

const en = JSON.parse(readFileSync("src/locales/en.json", "utf8"));
const bn = JSON.parse(readFileSync("src/locales/bn.json", "utf8"));
const enKeys = new Set(flatten(en));
const bnKeys = new Set(flatten(bn));
const missingInBn = [...enKeys].filter((key) => !bnKeys.has(key));
const missingInEn = [...bnKeys].filter((key) => !enKeys.has(key));

if (missingInBn.length || missingInEn.length) {
  for (const key of missingInBn) console.error(`missing in bn.json: ${key}`);
  for (const key of missingInEn) console.error(`missing in en.json: ${key}`);
  process.exit(1);
}

console.log(`i18n OK: ${enKeys.size} keys in both en.json and bn.json`);
