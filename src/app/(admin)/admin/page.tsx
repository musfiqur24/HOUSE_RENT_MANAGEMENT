export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
export default async function AdminRoot() { const u = await getCurrentUser(); redirect("/admin/dashboard"); }
