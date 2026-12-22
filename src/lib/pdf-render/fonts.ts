import { readFileSync } from "fs";
import path from "path";

/**
 * Fonts are bundled in public/fonts and inlined as base64 so Chromium can
 * render Bangla conjuncts (juktakkhor) in the PDF without system fonts.
 */
const cache = new Map<string, string>();

function fontFile(name: string, weight: number): string {
  const key = `${name}-${weight}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const file = path.join(process.cwd(), "public", "fonts", `${name}-${weight}.woff2`);
  const data = readFileSync(file).toString("base64");
  cache.set(key, data);
  return data;
}

export function pdfFontFaceCss() {
  return ["400", "600", "700"]
    .map(
      (weight) => `
@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: ${weight};
  src: url(data:font/woff2;base64,${fontFile("inter", Number(weight))}) format('woff2');
}
@font-face {
  font-family: 'Noto Sans Bengali';
  font-style: normal;
  font-weight: ${weight};
  src: url(data:font/woff2;base64,${fontFile("noto-sans-bengali", Number(weight))}) format('woff2');
}`
    )
    .join("\n");
}
