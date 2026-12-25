"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileImage, FileText, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MAX_TENANT_DOCUMENTS,
  MAX_TENANT_DOCUMENT_TOTAL_BYTES,
  TENANT_DOCUMENT_ACCEPT,
  TENANT_DOCUMENT_TYPES,
  isImageDocumentType,
} from "../document-upload";

type SelectedDocument = {
  id: string;
  file: File;
  previewUrl: string;
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentUploadField({ id = "documents", name = "documents" }: { id?: string; name?: string }) {
  const [selected, setSelected] = useState<SelectedDocument[]>([]);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef(selected);
  const idCounter = useRef(0);

  useEffect(
    () => () => {
      for (const item of selectedRef.current) URL.revokeObjectURL(item.previewUrl);
    },
    []
  );

  // Keep the native file input in sync with our list so removals and repeats submit correctly.
  const syncInput = (list: SelectedDocument[]) => {
    const input = inputRef.current;
    if (!input) return;
    const transfer = new DataTransfer();
    for (const item of list) transfer.items.add(item.file);
    input.files = transfer.files;
  };

  const commit = (list: SelectedDocument[]) => {
    selectedRef.current = list;
    setSelected(list);
    syncInput(list);
  };

  const addFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;
    const next = [...selectedRef.current];
    const problems: string[] = [];
    let totalSize = next.reduce((sum, item) => sum + item.file.size, 0);

    for (const file of incoming) {
      if (next.length >= MAX_TENANT_DOCUMENTS) {
        problems.push(`You can upload up to ${MAX_TENANT_DOCUMENTS} files.`);
        break;
      }
      if (!TENANT_DOCUMENT_TYPES.includes(file.type as (typeof TENANT_DOCUMENT_TYPES)[number])) {
        problems.push(`"${file.name}" is not a supported type (use PDF, PNG, JPG, WebP or GIF).`);
        continue;
      }
      if (totalSize + file.size > MAX_TENANT_DOCUMENT_TOTAL_BYTES) {
        problems.push("Total upload size must be 10 MB or less.");
        continue;
      }
      totalSize += file.size;
      next.push({ id: `doc-${++idCounter.current}`, file, previewUrl: URL.createObjectURL(file) });
    }

    commit(next);
    setError(Array.from(new Set(problems)).join(" "));
  };

  const removeFile = (idToRemove: string) => {
    const target = selectedRef.current.find((item) => item.id === idToRemove);
    if (target) URL.revokeObjectURL(target.previewUrl);
    commit(selectedRef.current.filter((item) => item.id !== idToRemove));
    setError("");
  };

  const totalSize = selected.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <div className="sm:col-span-2">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          Tenant documents <span className="font-normal text-ink-muted">(optional)</span>
        </label>
        <span className="text-xs tabular-nums text-ink-muted">
          {selected.length}/{MAX_TENANT_DOCUMENTS} files · {formatBytes(totalSize)} / 10 MB
        </span>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(Array.from(event.dataTransfer.files ?? []));
        }}
        className={cn(
          "rounded-xl border border-dashed bg-surface p-3 transition",
          dragging ? "border-brand-500 bg-brand-50/60" : "border-line hover:border-brand-300"
        )}
      >
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="file"
          multiple
          accept={TENANT_DOCUMENT_ACCEPT}
          className="sr-only"
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
          }}
        />
        <label htmlFor={id} className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
            <Upload className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-slate-800">Choose files or drag &amp; drop</span>
            <span className="block text-xs text-ink-muted">PDF, PNG, JPG, WebP or GIF · up to 5 files · max 10 MB total</span>
          </span>
        </label>

        {selected.length > 0 && (
          <ul className="mt-3 space-y-2 border-t border-line/70 pt-3">
            {selected.map((item) => {
              const isImage = isImageDocumentType(item.file.type);
              return (
                <li key={item.id} className="flex items-center gap-3 rounded-lg border border-line/80 bg-slate-50/60 px-2.5 py-2">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.previewUrl}
                      alt=""
                      className="h-9 w-9 shrink-0 rounded-lg border border-line object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                      <FileText className="h-4 w-4" aria-hidden />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      {isImage ? (
                        <FileImage className="h-3.5 w-3.5 shrink-0 text-brand-700" aria-hidden />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden />
                      )}
                      <span className="truncate" title={item.file.name}>{item.file.name}</span>
                    </span>
                    <span className="text-xs text-ink-muted">
                      {isImage ? "Image" : "PDF"} · {formatBytes(item.file.size)}
                    </span>
                  </span>
                  <a
                    href={item.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                  >
                    View
                  </a>
                  <button
                    type="button"
                    onClick={() => removeFile(item.id)}
                    aria-label={`Remove ${item.file.name}`}
                    className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs text-red-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
