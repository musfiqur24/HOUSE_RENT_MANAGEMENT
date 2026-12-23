import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter, type Viewer } from "@/lib/access";
import { isObjectId } from "@/lib/utils";
import { ApartmentModel, BuildingModel } from "@/modules/properties/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { AnnouncementModel } from "@/modules/notifications/model";

export type Crumb = { label: string; href?: string };

type ViewerLike = (Viewer & { role: string; tenancyId?: string }) | null;

const LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  admins: "Admins",
  properties: "Properties",
  apartments: "Apartments",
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

function labelFor(segment: string) {
  if (LABELS[segment]) return LABELS[segment];
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Resolves the human name behind an id segment, scoped to the viewer's workspace. */
async function resolveEntityName(parent: string | undefined, id: string, viewer: ViewerLike): Promise<string | null> {
  const isTenant = viewer?.role === "TENANT";
  const scope = viewer && !isTenant ? ownerFilter(viewer) : {};
  try {
    switch (parent) {
      case "apartments": {
        const apartment: any = await ApartmentModel.findOne({ _id: id, ...scope }).select("unitCode").lean();
        return apartment?.unitCode ?? null;
      }
      case "properties": {
        const building: any = await BuildingModel.findOne({ _id: id, ...scope }).select("name").lean();
        return building?.name ?? null;
      }
      case "tenants": {
        const tenancy: any = await TenancyModel.findOne({ _id: id, ...scope }).select("tenantProfileId").lean();
        if (!tenancy) return null;
        const profile: any = await TenantProfileModel.findById(tenancy.tenantProfileId).select("fullName").lean();
        return profile?.fullName ?? null;
      }
      case "payments": {
        const payment: any = await PaymentModel.findOne({ _id: id, ...scope }).select("receiptNo").lean();
        return payment ? payment.receiptNo || `Payment ${id.slice(-6)}` : null;
      }
      case "billing":
      case "invoices": {
        const invoiceScope = isTenant && viewer?.tenancyId ? { tenancyId: viewer.tenancyId } : scope;
        const invoice: any = await InvoiceModel.findOne({ _id: id, ...invoiceScope }).select("invoiceNo period").lean();
        return invoice ? invoice.invoiceNo || invoice.period : null;
      }
      case "announcements": {
        const announcement: any = await AnnouncementModel.findById(id).select("title").lean();
        return announcement?.title ?? null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/** Full trail (after Home) for a pathname, with real entity names where possible. */
export async function resolveBreadcrumbTrail(pathname: string): Promise<Crumb[]> {
  const segments = pathname.split("/").filter(Boolean);
  const trail = segments.slice(1);
  if (trail.length === 0) return [];
  const viewer = (await getCurrentUser()) as ViewerLike;

  // Apartment detail belongs to a property: Home > Properties > <building> > Unit.
  if (trail[0] === "apartments" && isObjectId(trail[1]) && trail.length === 2) {
    const scope = viewer && viewer.role !== "TENANT" ? ownerFilter(viewer) : {};
    try {
      const apartment: any = await ApartmentModel.findOne({ _id: trail[1], ...scope }).select("unitCode buildingId").lean();
      if (apartment) {
        const building: any = isObjectId(String(apartment.buildingId))
          ? await BuildingModel.findById(apartment.buildingId).select("name").lean()
          : null;
        return [
          { label: "Properties", href: "/admin/properties" },
          ...(building ? [{ label: building.name, href: `/admin/properties/${String(building._id)}` }] : []),
          { label: apartment.unitCode },
        ];
      }
    } catch {
      // fall through to the generic trail
    }
  }

  const items: Crumb[] = [];
  for (let index = 0; index < trail.length; index++) {
    const segment = trail[index];
    const parent = index > 0 ? trail[index - 1] : undefined;
    const resolved = isObjectId(segment) ? await resolveEntityName(parent, segment, viewer) : null;
    const last = index === trail.length - 1;
    items.push({
      label: resolved || (isObjectId(segment) ? "Details" : labelFor(segment)),
      href: last ? undefined : "/" + segments.slice(0, index + 2).join("/"),
    });
  }
  return items;
}
