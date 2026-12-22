"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";

const LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  admins: "Admins",
  properties: "Properties",
  tenants: "Tenants",
  billing: "Billing",
  payments: "Payments",
  reports: "Reports",
  announcements: "Announcements",
  sms: "SMS",
  "audit-log": "Audit log",
  settings: "Settings",
  messages: "Messages",
  invoices: "Invoices",
  portal: "Portal",
  apartment: "Apartment",
  profile: "Profile",
  notifications: "Notifications",
  support: "Support",
  pay: "Pay now",
  "change-password": "Change password",
  login: "Sign in",
};

function isObjectId(value: string) {
  return /^[0-9a-fA-F]{24}$/.test(value);
}

function labelFor(segment: string) {
  if (isObjectId(segment)) return "Details";
  if (LABELS[segment]) return LABELS[segment];
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Path-aware breadcrumb trail shown at the top of every page surface. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);
  const isPortal = segments[0] === "portal";
  const home = isPortal ? "/portal/dashboard" : "/admin/dashboard";
  // Drop the route-group root ("admin"/"portal"); Home represents it.
  const trail = segments.slice(1);

  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1.5 text-slate-500">
        <li>
          <Link href={home} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 font-medium text-slate-500 hover:bg-brand-50 hover:text-brand-700">
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>
        </li>
        {trail.map((segment, index) => {
          const href = "/" + segments.slice(0, index + 2).join("/");
          const last = index === trail.length - 1;
          return (
            <li key={href} className="flex items-center gap-1.5">
              <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
              {last ? (
                <span aria-current="page" className="rounded-md px-1.5 py-1 font-medium text-slate-900">
                  {labelFor(segment)}
                </span>
              ) : (
                <Link href={href} className="rounded-md px-1.5 py-1 hover:bg-brand-50 hover:text-brand-700">
                  {labelFor(segment)}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
