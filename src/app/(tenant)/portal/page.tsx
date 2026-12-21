export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
export default async function PortalRoot() { const u = await getCurrentUser(); redirect(u?.tenancyId ? "/portal/dashboard" : "/login"); }
