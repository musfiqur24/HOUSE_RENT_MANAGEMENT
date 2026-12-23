"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Building = { id: string; name: string };

/** Live filters for the apartments list: a searchable building dropdown and a debounced search box. */
export function ApartmentFilters({ buildings, buildingId, q }: { buildings: Building[]; buildingId?: string; q: string }) {
  const router = useRouter();
  const [search, setSearch] = useState(q);
  const [building, setBuilding] = useState(buildingId || "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const pickerRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  const selected = buildings.find((item) => item.id === building);
  const filtered = buildings.filter((item) => item.name.toLowerCase().includes(pickerQuery.trim().toLowerCase()));

  // Auto-apply: debounce typing and navigate with the updated query.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (building) params.set("buildingId", building);
      if (search.trim()) params.set("q", search.trim());
      const qs = params.toString();
      router.replace(`/admin/apartments${qs ? `?${qs}` : ""}`, { scroll: false });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search, building, router]);

  // Close the dropdown on outside click / Escape.
  useEffect(() => {
    if (!pickerOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setPickerOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  const choose = (id: string) => {
    setBuilding(id);
    setPickerOpen(false);
    setPickerQuery("");
  };

  return (
    <div className="flex flex-wrap items-end gap-2 text-sm">
      <div ref={pickerRef} className="relative w-full min-w-0 sm:w-56">
        <span className="mb-1 block text-[11px] text-slate-500">Building</span>
        <button
          type="button"
          onClick={() => setPickerOpen((value) => !value)}
          aria-haspopup="listbox"
          aria-expanded={pickerOpen}
          className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2 text-left text-sm hover:border-brand-300"
        >
          <span className={cn("truncate", selected ? "text-slate-900" : "text-slate-400")}>{selected?.name || "All buildings"}</span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition", pickerOpen && "rotate-180")} />
        </button>
        {pickerOpen && (
          <div className="absolute z-20 mt-1 w-full rounded-lg border border-line bg-white p-2 shadow-lg">
            <input
              autoFocus
              value={pickerQuery}
              onChange={(event) => setPickerQuery(event.target.value)}
              placeholder="Search buildings…"
              aria-label="Search buildings"
              className="mb-1 w-full rounded-md border border-line px-2 py-1.5 text-sm outline-none focus:border-brand-400"
            />
            <ul role="listbox" className="max-h-56 overflow-y-auto">
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={!building}
                  onClick={() => choose("")}
                  className={cn("w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-brand-50", !building && "bg-brand-50 font-medium text-brand-800")}
                >
                  All buildings
                </button>
              </li>
              {filtered.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.id === building}
                    onClick={() => choose(item.id)}
                    className={cn("w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-brand-50", item.id === building && "bg-brand-50 font-medium text-brand-800")}
                  >
                    {item.name}
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="px-2 py-1.5 text-xs text-slate-500">No buildings match</li>}
            </ul>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <span className="mb-1 block text-[11px] text-slate-500">Search</span>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Unit code or building"
            aria-label="Search apartments"
            className="min-h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white pl-8 pr-8 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-600/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {(building || search) && (
        <button
          type="button"
          onClick={() => {
            setBuilding("");
            setSearch("");
          }}
          className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 font-medium text-slate-700 hover:bg-slate-50"
        >
          Reset
        </button>
      )}
    </div>
  );
}
