export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { connectDB } from "@/lib/db";
import { ApartmentModel, BuildingModel } from "@/modules/properties/model";
import { TenancyModel } from "@/modules/tenancies/model";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { UserModel } from "@/modules/auth/model";
import { listAdmins } from "@/modules/admins/service";
import { monthKey } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { CreateAdminForm } from "@/modules/admins/components/create-admin-form";
import { CreateBuildingForm } from "@/modules/properties/components/create-building-form";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  BarChart3,
  Building2,
  CreditCard,
  FilePlus2,
  Megaphone,
  MessageSquare,
  Percent,
  Plus,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";


export default async function AdminDashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const scope = ownerFilter(user);
  const period = monthKey(new Date());
  const [totalUnits, occupied, activeTenancies, invoices, payments, buildings, adminCount, admins] = await Promise.all([
    ApartmentModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    ApartmentModel.countDocuments({ status: "OCCUPIED", isArchived: { $ne: true }, ...scope }),
    TenancyModel.countDocuments({ status: "ACTIVE", ...scope }),
    InvoiceModel.find({ period, ...scope }).lean(),
    PaymentModel.find({ status: "CONFIRMED", paidAt: { $gte: new Date(new Date().setDate(1)) }, ...scope }).lean(),
    BuildingModel.countDocuments({ isArchived: { $ne: true }, ...scope }),
    user.role === "SUPER_ADMIN" ? UserModel.countDocuments({ role: "ADMIN", isActive: true }) : Promise.resolve(0),
    user.role === "SUPER_ADMIN" ? listAdmins() : Promise.resolve([]),
  ]);
  const expected = invoices.reduce((s, i) => s + i.total, 0);
  const collected = payments.reduce((s, p) => s + p.amount, 0);
  const overdue = invoices.filter((i) => i.status === "OVERDUE").reduce((s, i) => s + i.balance, 0);
  const occupancy = totalUnits ? Math.round((occupied / totalUnits) * 100) : 0;
  const collectionRate = expected ? Math.min(100, Math.round((collected / expected) * 100)) : 0;
  const isSuper = user.role === "SUPER_ADMIN";

  return (
    <>
      <PageTitle
        title={isSuper ? "Platform dashboard" : "Dashboard"}
        subtitle={`${period} overview${isSuper ? " · all admin workspaces" : ""}`}
        action={
          isSuper ? (
            <Modal title="Create admin" description="Spin up a new admin workspace." trigger={<><Plus className="mr-2 h-4 w-4" /> Create admin</>}>
              <CreateAdminForm />
            </Modal>
          ) : (
            <Modal title="Add building" description="Create a new property in your workspace." trigger={<><Plus className="mr-2 h-4 w-4" /> Add building</>}>
              <CreateBuildingForm />
            </Modal>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isSuper && <Stat label="Admin workspaces" value={String(adminCount)} sub="active admins" icon={ShieldCheck} tone="forest" />}
        <Stat label="Buildings" value={String(buildings)} sub="properties in scope" icon={Building2} tone="teal" />
        <Stat label="Occupancy" value={`${occupancy}%`} sub={`${occupied} of ${totalUnits} units`} icon={Percent} tone="emerald" />
        <Stat label="Active tenancies" value={String(activeTenancies)} sub="tenants with a live lease" icon={Users} tone="mint" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Collections</h2>
              <p className="mt-1 text-sm text-slate-500">{period} · rent and charges</p>
            </div>
            <Badge tone={collectionRate >= 80 ? "green" : collectionRate > 0 ? "amber" : "slate"}>{collectionRate}% collected</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Collected this month</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">{formatMoney(collected)}</p>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500" style={{ width: `${collectionRate}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>{collectionRate}% of expected</span>
              <span>{formatMoney(expected)} target</span>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
              <MiniStat dot="bg-amber-400" label="Expected" value={formatMoney(expected)} />
              <MiniStat dot="bg-emerald-500" label="Collected" value={formatMoney(collected)} />
              <MiniStat dot="bg-rose-500" label="Overdue" value={formatMoney(overdue)} />
            </div>
            <p className="mt-4 text-xs text-slate-400">{payments.length} confirmed payment(s) this month.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="font-semibold">Quick actions</h2>
            <p className="mt-1 text-sm text-slate-500">Jump straight into the work you do most.</p>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2">
              {isSuper ? (
                <>
                  <Modal
                    title="Create admin"
                    description="Spin up a new admin workspace."
                    triggerVariant="plain"
                    triggerClassName={TILE}
                    trigger={<Tile icon={UserPlus} title="Create admin" hint="New workspace" />}
                  >
                    <CreateAdminForm />
                  </Modal>
                  <Modal
                    title="Add building"
                    description="Create a new property and assign it to an admin."
                    triggerVariant="plain"
                    triggerClassName={TILE}
                    trigger={<Tile icon={Building2} title="Add building" hint="New property" />}
                  >
                    <CreateBuildingForm admins={admins.map((a) => ({ id: String(a._id), name: a.name, phone: a.phone }))} />
                  </Modal>
                  <ActionLink href="/admin/admins" icon={ShieldCheck} title="Manage admins" hint="Access & passwords" />
                  <ActionLink href="/admin/reports" icon={BarChart3} title="View reports" hint="Metrics & breakdown" />
                </>
              ) : (
                <>
                  <Modal
                    title="Add building"
                    description="Create a new property in your workspace."
                    triggerVariant="plain"
                    triggerClassName={TILE}
                    trigger={<Tile icon={Building2} title="Add building" hint="New property" />}
                  >
                    <CreateBuildingForm />
                  </Modal>
                  <ActionLink href="/admin/tenants" icon={UserPlus} title="Assign tenant" hint="Units & tenancies" />
                  <ActionLink href="/admin/billing" icon={FilePlus2} title="Generate invoice" hint="Monthly billing" />
                  <ActionLink href="/admin/payments" icon={CreditCard} title="Record payment" hint="Cash, bank, wallet" />
                </>
              )}
              <ActionLink href="/admin/announcements" icon={Megaphone} title="Announcement" hint="Notify tenants" />
              <ActionLink href={isSuper ? "/admin/sms" : "/admin/reports"} icon={isSuper ? MessageSquare : BarChart3} title={isSuper ? "SMS gateway" : "View reports"} hint={isSuper ? "Delivery & logs" : "Your metrics"} />
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

const TILE =
  "group flex w-full items-center gap-3 rounded-xl border border-slate-200/80 bg-white/70 p-3 text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/60 hover:shadow-sm";

function Tile({ icon: Icon, title, hint }: { icon: React.ComponentType<{ className?: string }>; title: string; hint: string }) {
  return (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 transition group-hover:bg-brand-100">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-slate-800">{title}</span>
        <span className="block truncate text-xs text-slate-500">{hint}</span>
      </span>
    </>
  );
}

function ActionLink({ href, icon, title, hint }: { href: string; icon: React.ComponentType<{ className?: string }>; title: string; hint: string }) {
  return (
    <Link href={href} className={TILE}>
      <Tile icon={icon} title={title} hint={hint} />
    </Link>
  );
}

function MiniStat({ dot, label, value }: { dot: string; label: string; value: string }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
        {label}
      </p>
      <p className="mt-1 truncate text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  icon: Icon,
  tone = "emerald",
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "forest" | "teal" | "emerald" | "mint";
}) {
  const tones = {
    forest: "from-[#0a4636] to-[#16795c] shadow-emerald-900/25",
    teal: "from-teal-700 to-emerald-500 shadow-teal-700/25",
    emerald: "from-emerald-600 to-teal-400 shadow-emerald-600/25",
    mint: "from-[#0f6b51] to-[#5b9f86] shadow-brand-700/25",
  };
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white shadow-lg transition duration-300 hover:-translate-y-0.5 hover:shadow-xl",
        tones[tone]
      )}
    >
      <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/20 blur-xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-8 h-28 w-28 rounded-full bg-black/10 blur-xl" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-white/85">{label}</p>
          <p className="mt-4 truncate text-3xl font-semibold tracking-tight">{value}</p>
          {sub && <p className="mt-1 truncate text-xs text-white/70">{sub}</p>}
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-inset ring-white/25">
          <Icon className="h-4 w-4" />
        </span>
      </div>
    </div>
  );
}
