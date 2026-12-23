import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { ownerFilter, type Viewer } from "@/lib/access";
import { monthKey } from "@/lib/utils";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { ApartmentModel } from "@/modules/properties/model";
import { TenancyModel } from "@/modules/tenancies/model";

export type DashboardQuery = { buildingId?: string; from?: string; to?: string };

export type DashboardData = {
  kpis: {
    expected: number;
    collected: number;
    outstanding: number;
    arrears: number;
    collectionRate: number;
    occupancy: number;
    vacant: number;
    tenantsWithArrears: number;
    creditHeld: number;
    units: number;
    occupied: number;
  };
  monthly: Array<{ key: string; label: string; expected: number; collected: number; lastYear: number }>;
  byBuilding: Array<{ name: string; collected: number }>;
  methods: Array<{ method: string; amount: number; count: number }>;
  aging: Array<{ bucket: "bucket0" | "bucket31" | "bucket61"; amount: number; count: number }>;
  recentPayments: Array<{ id: string; receiptNo?: string; tenant: string; unit: string; amount: number; paidAt: Date; method: string }>;
  pendingClaims: Array<{ id: string; tenant: string; unit: string; amount: number; paidAt: Date; method: string }>;
  topOverdue: Array<{ tenancyId: string; tenant: string; unit: string; building: string; outstanding: number }>;
  leasesEnding: Array<{ tenancyId: string; tenant: string; unit: string; leaseEndDate: Date }>;
};

// Short-lived per-process cache. Keyed by viewer + filters, never shared across workspaces.
const cache = new Map<string, { at: number; data: DashboardData }>();
const CACHE_TTL_MS = 30_000;

function monthRange(query: DashboardQuery) {
  if (!query.from && !query.to) {
    const now = new Date();
    return Array.from({ length: 12 }, (_, index) => monthKey(new Date(now.getFullYear(), now.getMonth() - (11 - index), 1)));
  }
  const start = query.from || query.to!;
  const end = query.to || query.from!;
  const [startYear, startMonth] = start.split("-").map(Number);
  const [endYear, endMonth] = end.split("-").map(Number);
  const months: string[] = [];
  let cursor = new Date(startYear, startMonth - 1, 1);
  const last = new Date(endYear, endMonth - 1, 1);
  while (cursor <= last && months.length < 24) {
    months.push(monthKey(cursor));
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return months;
}

function monthBounds(months: string[]) {
  const [firstYear, firstMonth] = months[0].split("-").map(Number);
  const [lastYear, lastMonth] = months[months.length - 1].split("-").map(Number);
  return { start: new Date(Date.UTC(firstYear, firstMonth - 1, 1)), end: new Date(Date.UTC(lastYear, lastMonth, 0, 23, 59, 59, 999)) };
}

export async function getDashboardData(query: DashboardQuery, viewer: Viewer, locale = "en"): Promise<DashboardData> {
  const cacheKey = `${viewer.sub}:${viewer.role}:${query.buildingId || ""}:${query.from || ""}:${query.to || ""}:${locale}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.data;

  await connectDB();
  const scope = ownerFilter(viewer);
  const ownerMatch: Record<string, any> = scope.ownerId ? { ownerId: new Types.ObjectId(String(scope.ownerId)) } : {};
  const buildingId = query.buildingId ? new Types.ObjectId(query.buildingId) : undefined;
  const apartmentIds = buildingId
    ? (await ApartmentModel.find({ buildingId, ...ownerMatch }).select("_id").lean()).map((apartment: any) => apartment._id)
    : null;
  const apartmentMatch: Record<string, any> = apartmentIds ? { apartmentId: { $in: apartmentIds } } : {};
  const invoiceBase: Record<string, any> = { ...ownerMatch, ...apartmentMatch, status: { $nin: ["DRAFT", "VOID"] } };
  const paymentBase: Record<string, any> = { ...ownerMatch, ...apartmentMatch, status: "CONFIRMED" };

  const months = monthRange(query);
  const { start, end } = monthBounds(months);
  const currentKey = monthKey(new Date());
  const now = new Date();

  const [
    expectedByMonth,
    collectedByMonth,
    outstandingAgg,
    arrearsAgg,
    units,
    occupied,
    tenantsWithArrearsAgg,
    creditAgg,
    byBuilding,
    methods,
    aging,
    recentPayments,
    pendingClaims,
    topOverdue,
    leasesEnding,
  ] = await Promise.all([
    InvoiceModel.aggregate([
      { $match: { ...invoiceBase, period: { $in: months } } },
      { $group: { _id: "$period", total: { $sum: "$total" } } },
    ]),
    PaymentModel.aggregate([
      { $match: { ...paymentBase, paidAt: { $gte: start, $lte: end } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$paidAt", timezone: "Asia/Dhaka" } }, total: { $sum: "$amount" } } },
    ]),
    InvoiceModel.aggregate([{ $match: { ...invoiceBase, balance: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: "$balance" } } }]),
    // Opening arrears: unpaid balances from months before the current one.
    InvoiceModel.aggregate([
      { $match: { ...invoiceBase, balance: { $gt: 0 }, period: { $lt: currentKey } } },
      { $group: { _id: null, total: { $sum: "$balance" } } },
    ]),
    ApartmentModel.countDocuments({ isArchived: { $ne: true }, ...ownerMatch, ...(buildingId ? { buildingId } : {}) }),
    ApartmentModel.countDocuments({ status: "OCCUPIED", isArchived: { $ne: true }, ...ownerMatch, ...(buildingId ? { buildingId } : {}) }),
    InvoiceModel.aggregate([
      { $match: { ...invoiceBase, balance: { $gt: 0 }, dueDate: { $lt: now } } },
      { $group: { _id: "$tenancyId" } },
      { $count: "count" },
    ]),
    PaymentModel.aggregate([
      { $match: { ...ownerMatch, status: { $in: ["CONFIRMED", "REVERSED"] } } },
      { $group: { _id: "$tenancyId", total: { $sum: "$amount" } } },
      {
        $lookup: {
          from: "paymentallocations",
          let: { tid: "$_id" },
          pipeline: [
            { $match: { $expr: { $eq: ["$tenancyId", "$$tid"] }, reversedAt: { $exists: false } } },
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ],
          as: "alloc",
        },
      },
      { $project: { credit: { $max: [0, { $subtract: ["$total", { $ifNull: [{ $arrayElemAt: ["$alloc.total", 0] }, 0] }] }] } } },
      { $group: { _id: null, total: { $sum: "$credit" } } },
    ]),
    PaymentModel.aggregate([
      { $match: { ...paymentBase, paidAt: { $gte: start, $lte: end } } },
      { $lookup: { from: "apartments", localField: "apartmentId", foreignField: "_id", as: "apt" } },
      { $unwind: { path: "$apt", preserveNullAndEmptyArrays: true } },
      { $group: { _id: "$apt.buildingId", collected: { $sum: "$amount" } } },
      { $lookup: { from: "buildings", localField: "_id", foreignField: "_id", as: "building" } },
      { $unwind: { path: "$building", preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, name: { $ifNull: ["$building.name", "—"] }, collected: 1 } },
      { $sort: { collected: -1 } },
      { $limit: 12 },
    ]),
    PaymentModel.aggregate([
      { $match: { ...paymentBase, paidAt: { $gte: start, $lte: end } } },
      { $group: { _id: "$method", amount: { $sum: "$amount" }, count: { $sum: 1 } } },
      { $project: { _id: 0, method: "$_id", amount: 1, count: 1 } },
      { $sort: { amount: -1 } },
    ]),
    InvoiceModel.aggregate([
      { $match: { ...invoiceBase, balance: { $gt: 0 }, dueDate: { $lt: now } } },
      {
        $group: {
          _id: null,
          bucket0: { $sum: { $cond: [{ $lte: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 30] }, "$balance", 0] } },
          bucket31: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 30] },
                    { $lte: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 60] },
                  ],
                },
                "$balance",
                0,
              ],
            },
          },
          bucket61: { $sum: { $cond: [{ $gt: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 60] }, "$balance", 0] } },
          count0: { $sum: { $cond: [{ $lte: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 30] }, 1, 0] } },
          count31: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 30] },
                    { $lte: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 60] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          count61: { $sum: { $cond: [{ $gt: [{ $divide: [{ $subtract: [now, "$dueDate"] }, 86_400_000] }, 60] }, 1, 0] } },
        },
      },
    ]),
    PaymentModel.aggregate([
      { $match: paymentBase },
      { $sort: { paidAt: -1 } },
      { $limit: 6 },
      { $lookup: { from: "tenancies", localField: "tenancyId", foreignField: "_id", as: "tenancy" } },
      { $unwind: { path: "$tenancy", preserveNullAndEmptyArrays: true } },
      { $lookup: { from: "tenantprofiles", localField: "tenancy.tenantProfileId", foreignField: "_id", as: "profile" } },
      { $lookup: { from: "apartments", localField: "apartmentId", foreignField: "_id", as: "apt" } },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          receiptNo: 1,
          amount: 1,
          paidAt: 1,
          method: 1,
          tenant: { $ifNull: [{ $arrayElemAt: ["$profile.fullName", 0] }, "Tenant"] },
          unit: { $ifNull: [{ $arrayElemAt: ["$apt.unitCode", 0] }, "—"] },
        },
      },
    ]),
    PaymentModel.aggregate([
      { $match: { ...ownerMatch, status: "PENDING_CONFIRMATION" } },
      { $sort: { paidAt: -1 } },
      { $limit: 5 },
      { $lookup: { from: "tenancies", localField: "tenancyId", foreignField: "_id", as: "tenancy" } },
      { $unwind: { path: "$tenancy", preserveNullAndEmptyArrays: true } },
      { $lookup: { from: "tenantprofiles", localField: "tenancy.tenantProfileId", foreignField: "_id", as: "profile" } },
      { $lookup: { from: "apartments", localField: "apartmentId", foreignField: "_id", as: "apt" } },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          amount: 1,
          paidAt: 1,
          method: 1,
          tenant: { $ifNull: [{ $arrayElemAt: ["$profile.fullName", 0] }, "Tenant"] },
          unit: { $ifNull: [{ $arrayElemAt: ["$apt.unitCode", 0] }, "—"] },
        },
      },
    ]),
    InvoiceModel.aggregate([
      { $match: { ...invoiceBase, balance: { $gt: 0 }, dueDate: { $lt: now } } },
      { $group: { _id: "$tenancyId", outstanding: { $sum: "$balance" } } },
      { $sort: { outstanding: -1 } },
      { $limit: 5 },
      { $lookup: { from: "tenancies", localField: "_id", foreignField: "_id", as: "tenancy" } },
      { $unwind: { path: "$tenancy", preserveNullAndEmptyArrays: true } },
      { $lookup: { from: "tenantprofiles", localField: "tenancy.tenantProfileId", foreignField: "_id", as: "profile" } },
      { $lookup: { from: "apartments", localField: "tenancy.apartmentId", foreignField: "_id", as: "apt" } },
      { $lookup: { from: "buildings", localField: "apt.buildingId", foreignField: "_id", as: "building" } },
      {
        $project: {
          _id: 0,
          tenancyId: { $toString: "$_id" },
          tenant: { $ifNull: [{ $arrayElemAt: ["$profile.fullName", 0] }, "Tenant"] },
          unit: { $ifNull: [{ $arrayElemAt: ["$apt.unitCode", 0] }, "—"] },
          building: { $ifNull: [{ $arrayElemAt: ["$building.name", 0] }, "—"] },
          outstanding: 1,
        },
      },
    ]),
    TenancyModel.aggregate([
      { $match: { ...ownerMatch, status: "ACTIVE", leaseEndDate: { $gte: now, $lte: new Date(now.getTime() + 60 * 86_400_000) } } },
      { $sort: { leaseEndDate: 1 } },
      { $limit: 5 },
      { $lookup: { from: "tenantprofiles", localField: "tenantProfileId", foreignField: "_id", as: "profile" } },
      { $lookup: { from: "apartments", localField: "apartmentId", foreignField: "_id", as: "apt" } },
      {
        $project: {
          _id: 0,
          tenancyId: { $toString: "$_id" },
          tenant: { $ifNull: [{ $arrayElemAt: ["$profile.fullName", 0] }, "Tenant"] },
          unit: { $ifNull: [{ $arrayElemAt: ["$apt.unitCode", 0] }, "—"] },
          leaseEndDate: 1,
        },
      },
    ]),
  ]);

  const expectedBy = new Map<string, number>(expectedByMonth.map((row: any) => [row._id, row.total]));
  const collectedBy = new Map<string, number>(collectedByMonth.map((row: any) => [row._id, row.total]));
  const monthly = months.map((key) => {
    const lastYearKey = `${Number(key.slice(0, 4)) - 1}${key.slice(4)}`;
    return {
      key,
      label: new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { month: "short" }).format(new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1)),
      expected: expectedBy.get(key) ?? 0,
      collected: collectedBy.get(key) ?? 0,
      lastYear: collectedBy.get(lastYearKey) ?? 0,
    };
  });
  const expected = expectedBy.get(currentKey) ?? 0;
  const collected = collectedBy.get(currentKey) ?? 0;
  const arrears = arrearsAgg[0]?.total ?? 0;
  const agingRow: any = aging[0] || {};
  const data: DashboardData = {
    kpis: {
      expected,
      collected,
      outstanding: outstandingAgg[0]?.total ?? 0,
      arrears,
      // Collected / (this month's expected + unpaid arrears from earlier months).
      collectionRate: expected + arrears > 0 ? Math.round((collected / (expected + arrears)) * 100) : 0,
      occupancy: units ? Math.round((occupied / units) * 100) : 0,
      vacant: Math.max(0, units - occupied),
      tenantsWithArrears: tenantsWithArrearsAgg[0]?.count ?? 0,
      creditHeld: creditAgg[0]?.total ?? 0,
      units,
      occupied,
    },
    monthly,
    byBuilding,
    methods,
    aging: [
      { bucket: "bucket0", amount: agingRow.bucket0 || 0, count: agingRow.count0 || 0 },
      { bucket: "bucket31", amount: agingRow.bucket31 || 0, count: agingRow.count31 || 0 },
      { bucket: "bucket61", amount: agingRow.bucket61 || 0, count: agingRow.count61 || 0 },
    ],
    recentPayments,
    pendingClaims,
    topOverdue,
    leasesEnding,
  };
  cache.set(cacheKey, { at: Date.now(), data });
  if (cache.size > 200) cache.clear();
  return data;
}
