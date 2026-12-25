import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { AppError } from "./errors";

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** Saves an uploaded file under /public/uploads/<folder> and returns its public URL. */
export async function saveUpload(file: File, folder: string, options: { allowed?: string[]; maxBytes?: number } = {}) {
  const allowed = options.allowed ?? Object.keys(EXTENSIONS);
  if (!allowed.includes(file.type)) throw new AppError("Unsupported file type", 400, "BAD_FILE_TYPE");
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  if (file.size > maxBytes) throw new AppError(`File is larger than ${Math.round(maxBytes / (1024 * 1024))} MB`, 400, "FILE_TOO_LARGE");
  const extension = EXTENSIONS[file.type] ?? "bin";
  const name = `${new Date().toISOString().slice(0, 10)}-${randomBytes(12).toString("hex")}.${extension}`;
  const directory = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), Buffer.from(await file.arrayBuffer()));
  return { url: `/uploads/${folder}/${name}`, name, size: file.size, type: file.type };
}
