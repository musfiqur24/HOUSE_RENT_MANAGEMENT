import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

// Writes the OpenAPI document served at /api/mobile/v1/docs to docs/api/openapi.json.
for (const file of [".env.local", ".env"]) {
  const full = path.resolve(process.cwd(), file);
  if (existsSync(full)) {
    const load = (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile;
    if (typeof load === "function") load(full);
    break;
  }
}

const { getOpenApiDocument } = await import("../modules/mobile/openapi");
const document = getOpenApiDocument();
const directory = path.join(process.cwd(), "docs", "api");
mkdirSync(directory, { recursive: true });
writeFileSync(path.join(directory, "openapi.json"), `${JSON.stringify(document, null, 2)}\n`);
console.log(`Wrote docs/api/openapi.json (${Object.keys(document.paths).length} paths)`);
process.exit(0);
