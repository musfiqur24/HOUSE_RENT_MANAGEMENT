import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { ApartmentModel } from "@/modules/properties/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { LedgerEntryModel } from "@/modules/ledger/model";
import { ensureLedgerBackfill } from "@/modules/payments/service";
import type { ReportQuery } from "./schema";

export type ReportRepoResult = {
  rows: any[];
  totalRows: number;
  totals?: Record<string, any> | null;
};

const oid = (value?: string | null) => (value ? new Types.ObjectId(value) : undefined);

function scopeMatch(scope: Record<string, unknown>) {
  const match: Record<string, any> = {};
  if (scope.ownerId) match.ownerId = new Types.ObjectId(String(scope.ownerId));
  return match;
}

function periodMatch(query: ReportQuery) {
  const from = query.from || query.month;
  const to = query.to || query.month;
  if (query.year) return { $gte: `${query.year}-01`, $lte: `${query.year}-12` };
  if (!from && !to) return undefined;
  return { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
}

function monthStart(month: string) {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1, 1));
}

function monthEnd(month: string) {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value, 0, 23, 59, 59, 999));
}

function paidAtMatch(query: ReportQuery) {
  const from = query.from || query.month;
  const to = query.to || query.month;
  if (query.year) return { $gte: new Date(Date.UTC(query.year, 0, 1)), $lte: new Date(Date.UTC(query.year, 11, 31, 23, 59, 59, 999)) };
  if (!from && !to) return undefined;
  return { ...(from ? { $gte: monthStart(from) } : {}), ...(to ? { $lte: monthEnd(to) } : {}) };
}

/** Apartment ids for a building/floor/apartment filter (already owner scoped). */
async function resolveApartmentIds(query: ReportQuery, scope: Record<string, unknown>) {
  if (query.apartmentId) return [new Types.ObjectId(query.apartmentId)];
  if (!query.buildingId && !query.floorId) return null;
  const match: Record<string, any> = { ...scopeMatch(scope) };
  if (query.buildingId) match.buildingId = oid(query.buildingId);
  if (query.floorId) match.floorId = oid(query.floorId);
  const apartments = await ApartmentModel.find(match).select("_id").lean();
  return apartments.map((apartment: any) => apartment._id as Types.ObjectId);
}

function apartmentFilter(ids: Types.ObjectId[] | null) {
  return ids ? { apartmentId: { $in: ids } } : {};
}

function rateExpression() {
  return {
    $cond: [{ $gt: ["$billed", 0] }, { $round: [{ $multiply: [{ $divide: ["$collected", "$billed"] }, 100] }, 1] }, 0],
  };
}

async function paginate(
  model: any,
  pipeline: any[],
  options: { page: number; pageSize: number; totalsSpec?: Record<string, any>; sort?: Record<string, 1 | -1> }
): Promise<ReportRepoResult> {
  const skip = (options.page - 1) * options.pageSize;
  const facet: Record<string, any[]> = {
    rows: [{ $skip: skip }, { $limit: options.pageSize }],
    meta: [{ $group: { _id: null, total: { $sum: 1 } } }],
  };
  if (options.totalsSpec) facet.totals = [{ $group: options.totalsSpec }];
  const stages = [...pipeline];
  if (options.sort) stages.push({ $sort: options.sort });
  const [result] = await model.aggregate([...stages, { $facet: facet }]);
  return {
    rows: result?.rows ?? [],
    totalRows: result?.meta?.[0]?.total ?? 0,
    totals: result?.totals?.[0] ?? null,
  };
}

function sortFromQuery(query: ReportQuery, allowed: string[], fallback: Record<string, 1 | -1>) {
  if (query.sort && allowed.includes(query.sort)) return { [query.sort]: query.dir === "asc" ? 1 : -1 } as Record<string, 1 | -1>;
  return fallback;
}

// ---------------------------------------------------------------------------
// Building reports
// ---------------------------------------------------------------------------

export async function buildingRentReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  const apartmentIds = await resolveApartmentIds(query, scope);
  const match: Record<string, any> = { ...scopeMatch(scope), ...apartmentFilter(apartmentIds) };
  const period = periodMatch(query);
  if (period) match.period = period;
  match.status = query.status || { $nin: ["DRAFT", "VOID"] };

  const pipeline: any[] = [
    { $match: match },
    { $lookup: { from: "apartments", localField: "apartmentId", foreignField: "_id", as: "apt" } },
    { $unwind: "$apt" },
    {
      $group: {
        _id: "$apt.buildingId",
        billed: { $sum: "$total" },
        collected: { $sum: "$paidAmount" },
        outstanding: { $sum: "$balance" },
      },
    },
    { $lookup: { from: "buildings", localField: "_id", foreignField: "_id", as: "building" } },
    { $unwind: { path: "$building", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: "apartments",
        let: { bid: "$_id" },
        pipeline: [
          { $match: { $expr: { $eq: ["$buildingId", "$$bid"] }, isArchived: { $ne: true } } },
          {
            $group: {
              _id: null,
              units: { $sum: 1 },
              occupied: { $sum: { $cond: [{ $eq: ["$status", "OCCUPIED"] }, 1, 0] } },
            },
          },
        ],
        as: "occupancy",
      },
    },
    {
      $addFields: {
        units: { $ifNull: [{ $arrayElemAt: ["$occupancy.units", 0] }, 0] },
        occupied: { $ifNull: [{ $arrayElemAt: ["$occupancy.occupied", 0] }, 0] },
      },
    },
    {
      $project: {
        _id: 0,
        buildingId: { $toString: "$_id" },
        building: { $ifNull: ["$building.name", "—"] },
        units: 1,
        occupied: 1,
        vacant: { $subtract: ["$units", "$occupied"] },
        billed: 1,
        collected: 1,
        outstanding: 1,
        rate: rateExpression(),
      },
    },
  ];

  return paginate(InvoiceModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["building", "billed", "collected", "outstanding", "rate"], { building: 1 }),
    totalsSpec: {
      _id: null,
      units: { $sum: "$units" },
      occupied: { $sum: "$occupied" },
      vacant: { $sum: "$vacant" },
      billed: { $sum: "$billed" },
      collected: { $sum: "$collected" },
      outstanding: { $sum: "$outstanding" },
    },
  });
}

async function buildingPeriodReport(query: ReportQuery, scope: Record<string, unknown>, yearly: boolean): Promise<ReportRepoResult> {
  await connectDB();
  const apartmentIds = await resolveApartmentIds(query, scope);
  const match: Record<string, any> = { ...scopeMatch(scope), ...apartmentFilter(apartmentIds), status: { $nin: ["DRAFT", "VOID"] } };
  const period = periodMatch(query);
  if (period) match.period = period;
  if (query.status) match.status = query.status;
  const pipeline: any[] = [
    { $match: match },
    {
      $group: {
        _id: yearly ? { $substrCP: ["$period", 0, 4] } : "$period",
        billed: { $sum: "$total" },
        collected: { $sum: "$paidAmount" },
        outstanding: { $sum: "$balance" },
      },
    },
    { $project: { _id: 0, period: "$_id", billed: 1, collected: 1, outstanding: 1, rate: rateExpression() } },
  ];
  return paginate(InvoiceModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["period", "billed", "collected", "outstanding", "rate"], { period: 1 }),
    totalsSpec: { _id: null, billed: { $sum: "$billed" }, collected: { $sum: "$collected" }, outstanding: { $sum: "$outstanding" } },
  });
}

export function buildingMonthlyReport(query: ReportQuery, scope: Record<string, unknown>) {
  return buildingPeriodReport(query, scope, false);
}

export function buildingYearlyReport(query: ReportQuery, scope: Record<string, unknown>) {
  return buildingPeriodReport(query, scope, true);
}

// ---------------------------------------------------------------------------
// Admin collection
// ---------------------------------------------------------------------------

export async function adminCollectionReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  const apartmentIds = await resolveApartmentIds(query, scope);
  const match: Record<string, any> = { ...scopeMatch(scope), ...apartmentFilter(apartmentIds), status: "CONFIRMED" };
  const paidAt = paidAtMatch(query);
  if (paidAt) match.paidAt = paidAt;
  if (query.tenancyId) match.tenancyId = oid(query.tenancyId);

  const pipeline: any[] = [
    { $match: match },
    { $addFields: { adminId: { $ifNull: ["$approvedBy", "$recordedBy"] } } },
    ...(query.adminId ? [{ $match: { adminId: oid(query.adminId) } }] : []),
    {
      $group: {
        _id: "$adminId",
        count: { $sum: 1 },
        collected: { $sum: "$amount" },
        cash: { $sum: { $cond: [{ $eq: ["$method", "CASH"] }, "$amount", 0] } },
        bank: { $sum: { $cond: [{ $eq: ["$method", "BANK"] }, "$amount", 0] } },
        wallet: { $sum: { $cond: [{ $eq: ["$method", "MOBILE_WALLET"] }, "$amount", 0] } },
        online: { $sum: { $cond: [{ $eq: ["$method", "ONLINE"] }, "$amount", 0] } },
      },
    },
    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "admin" } },
    {
      $project: {
        _id: 0,
        adminId: { $toString: "$_id" },
        admin: { $ifNull: [{ $arrayElemAt: ["$admin.name", 0] }, "System"] },
        count: 1,
        collected: 1,
        cash: 1,
        bank: 1,
        wallet: 1,
        online: 1,
      },
    },
  ];
  return paginate(PaymentModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["admin", "count", "collected"], { collected: -1 }),
    totalsSpec: { _id: null, count: { $sum: "$count" }, collected: { $sum: "$collected" }, cash: { $sum: "$cash" }, bank: { $sum: "$bank" }, wallet: { $sum: "$wallet" }, online: { $sum: "$online" } },
  });
}

// ---------------------------------------------------------------------------
// Tenant reports
// ---------------------------------------------------------------------------

async function tenancyBaseMatch(query: ReportQuery, scope: Record<string, unknown>) {
  const apartmentIds = await resolveApartmentIds(query, scope);
  const match: Record<string, any> = { ...scopeMatch(scope), ...apartmentFilter(apartmentIds) };
  if (query.tenancyId) match._id = oid(query.tenancyId);
  if (query.tenantProfileId) match.tenantProfileId = oid(query.tenantProfileId);
  if (!query.tenancyId && !query.tenantProfileId) match.status = "ACTIVE";
  return match;
}

export async function tenantRentReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  const match = await tenancyBaseMatch(query, scope);
  const period = periodMatch(query);
  const invoiceMatch: Record<string, any> = { $expr: { $eq: ["$tenancyId", "$$tid"] }, status: query.status || { $nin: ["DRAFT", "VOID"] } };
  if (period) invoiceMatch.period = period;

  const pipeline: any[] = [
    { $match: match },
    { $lookup: { from: "apartments", localField: "apartmentId", foreignField: "_id", as: "apt" } },
    { $unwind: { path: "$apt", preserveNullAndEmptyArrays: true } },
    { $lookup: { from: "tenantprofiles", localField: "tenantProfileId", foreignField: "_id", as: "profile" } },
    { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: "invoices",
        let: { tid: "$_id" },
        pipeline: [
          { $match: invoiceMatch },
          {
            $group: {
              _id: null,
              billed: { $sum: "$total" },
              collected: { $sum: "$paidAmount" },
              outstanding: { $sum: "$balance" },
              monthsOverdue: { $sum: { $cond: [{ $and: [{ $gt: ["$balance", 0] }, { $lt: ["$dueDate", "$$NOW"] }] }, 1, 0] } },
            },
          },
        ],
        as: "inv",
      },
    },
    {
      $lookup: {
        from: "payments",
        let: { tid: "$_id" },
        pipeline: [
          { $match: { $expr: { $eq: ["$tenancyId", "$$tid"] }, status: "CONFIRMED" } },
          { $group: { _id: null, total: { $sum: "$amount" }, last: { $max: "$paidAt" } } },
        ],
        as: "pay",
      },
    },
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
    {
      $project: {
        _id: 0,
        tenancyId: { $toString: "$_id" },
        tenant: { $ifNull: ["$profile.fullName", "—"] },
        unit: { $ifNull: ["$apt.unitCode", "—"] },
        billed: { $ifNull: [{ $arrayElemAt: ["$inv.billed", 0] }, 0] },
        collected: { $ifNull: [{ $arrayElemAt: ["$inv.collected", 0] }, 0] },
        outstanding: { $ifNull: [{ $arrayElemAt: ["$inv.outstanding", 0] }, 0] },
        credit: {
          $max: [
            0,
            {
              $subtract: [
                { $ifNull: [{ $arrayElemAt: ["$pay.total", 0] }, 0] },
                { $ifNull: [{ $arrayElemAt: ["$alloc.total", 0] }, 0] },
              ],
            },
          ],
        },
        lastPayment: { $arrayElemAt: ["$pay.last", 0] },
        monthsOverdue: { $ifNull: [{ $arrayElemAt: ["$inv.monthsOverdue", 0] }, 0] },
      },
    },
  ];

  return paginate(TenancyModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["tenant", "unit", "billed", "collected", "outstanding", "credit", "monthsOverdue"], { tenant: 1 }),
    totalsSpec: { _id: null, billed: { $sum: "$billed" }, collected: { $sum: "$collected" }, outstanding: { $sum: "$outstanding" }, credit: { $sum: "$credit" }, monthsOverdue: { $sum: "$monthsOverdue" } },
  });
}

async function tenantPeriodReport(query: ReportQuery, scope: Record<string, unknown>, yearly: boolean): Promise<ReportRepoResult> {
  await connectDB();
  if (!query.tenancyId) throw new Error("TENANCY_REQUIRED");
  const match: Record<string, any> = { ...scopeMatch(scope), tenancyId: oid(query.tenancyId), status: { $ne: "VOID" } };
  const period = periodMatch(query);
  if (period) match.period = period;
  if (query.status) match.status = query.status;
  const pipeline: any[] = [
    { $match: match },
    {
      $group: {
        _id: yearly ? { $substrCP: ["$period", 0, 4] } : "$period",
        billed: { $sum: "$total" },
        collected: { $sum: "$paidAmount" },
        outstanding: { $sum: "$balance" },
        invoices: { $sum: 1 },
      },
    },
    { $project: { _id: 0, period: "$_id", billed: 1, collected: 1, outstanding: 1, invoices: 1 } },
  ];
  return paginate(InvoiceModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["period", "billed", "collected", "outstanding"], { period: 1 }),
    totalsSpec: { _id: null, billed: { $sum: "$billed" }, collected: { $sum: "$collected" }, outstanding: { $sum: "$outstanding" }, invoices: { $sum: "$invoices" } },
  });
}

export function tenantMonthlyReport(query: ReportQuery, scope: Record<string, unknown>) {
  return tenantPeriodReport(query, scope, false);
}

export function tenantYearlyReport(query: ReportQuery, scope: Record<string, unknown>) {
  return tenantPeriodReport(query, scope, true);
}

export async function tenantStatementReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  if (!query.tenancyId) throw new Error("TENANCY_REQUIRED");
  const tenancy = await TenancyModel.findOne({ _id: query.tenancyId, ...scopeMatch(scope) }).select("_id").lean();
  if (!tenancy) throw new Error("NOT_FOUND");
  await ensureLedgerBackfill(query.tenancyId);
  const match: Record<string, any> = { ...scopeMatch(scope), tenancyId: oid(query.tenancyId) };
  if (query.from || query.to) {
    const from = query.from ? monthStart(query.from) : undefined;
    const to = query.to ? monthEnd(query.to) : undefined;
    match.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  }
  const skip = (query.page - 1) * query.pageSize;
  const [rows, totalRows, totals] = await Promise.all([
    LedgerEntryModel.find(match).sort({ date: 1, createdAt: 1, _id: 1 }).skip(skip).limit(query.pageSize).lean(),
    LedgerEntryModel.countDocuments(match),
    LedgerEntryModel.aggregate([
      { $match: match },
      { $group: { _id: null, debit: { $sum: "$debit" }, credit: { $sum: "$credit" } } },
    ]),
  ]);
  return {
    rows: rows.map((entry: any) => ({
      date: entry.date,
      type: entry.type,
      note: entry.note || entry.refType || "",
      debit: entry.debit,
      credit: entry.credit,
      balance: entry.runningBalance,
    })),
    totalRows,
    totals: totals[0] ? { debit: totals[0].debit, credit: totals[0].credit } : null,
  };
}

// ---------------------------------------------------------------------------
// Arrears aging
// ---------------------------------------------------------------------------

export async function arrearsAgingReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  const apartmentIds = await resolveApartmentIds(query, scope);
  const match: Record<string, any> = {
    ...scopeMatch(scope),
    ...apartmentFilter(apartmentIds),
    balance: { $gt: 0 },
    dueDate: { $lt: new Date() },
    status: { $nin: ["DRAFT", "VOID"] },
  };
  const days = { $divide: [{ $subtract: ["$$NOW", "$dueDate"] }, 86_400_000] };
  const groupByBuilding = query.groupBy === "building";

  const pipeline: any[] = [
    { $match: match },
    { $lookup: { from: "apartments", localField: "apartmentId", foreignField: "_id", as: "apt" } },
    { $unwind: { path: "$apt", preserveNullAndEmptyArrays: true } },
    ...(groupByBuilding
      ? []
      : [
          { $lookup: { from: "tenancies", localField: "tenancyId", foreignField: "_id", as: "tenancy" } },
          { $unwind: { path: "$tenancy", preserveNullAndEmptyArrays: true } },
          { $lookup: { from: "tenantprofiles", localField: "tenancy.tenantProfileId", foreignField: "_id", as: "profile" } },
          { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
        ]),
    {
      $group: {
        _id: groupByBuilding ? "$apt.buildingId" : "$tenancyId",
        periods: { $addToSet: "$period" },
        outstanding: { $sum: "$balance" },
        bucket0: { $sum: { $cond: [{ $lte: [days, 30] }, "$balance", 0] } },
        bucket31: { $sum: { $cond: [{ $and: [{ $gt: [days, 30] }, { $lte: [days, 60] }] }, "$balance", 0] } },
        bucket61: { $sum: { $cond: [{ $gt: [days, 60] }, "$balance", 0] } },
        buildingId: { $first: "$apt.buildingId" },
        tenantName: { $first: "$profile.fullName" },
        unit: { $first: "$apt.unitCode" },
        tenancyId: { $first: "$tenancyId" },
      },
    },
    { $lookup: { from: "buildings", localField: "buildingId", foreignField: "_id", as: "building" } },
    { $unwind: { path: "$building", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        name: groupByBuilding ? { $ifNull: ["$building.name", "—"] } : { $ifNull: ["$tenantName", "—"] },
        building: { $ifNull: ["$building.name", "—"] },
        unit: groupByBuilding ? "$$REMOVE" : { $ifNull: ["$unit", "—"] },
        tenancyId: { $toString: "$tenancyId" },
        outstanding: 1,
        bucket0: 1,
        bucket31: 1,
        bucket61: 1,
        monthsOverdue: { $size: "$periods" },
      },
    },
  ];

  return paginate(InvoiceModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["name", "building", "outstanding", "bucket0", "bucket31", "bucket61", "monthsOverdue"], { outstanding: -1 }),
    totalsSpec: { _id: null, outstanding: { $sum: "$outstanding" }, bucket0: { $sum: "$bucket0" }, bucket31: { $sum: "$bucket31" }, bucket61: { $sum: "$bucket61" }, monthsOverdue: { $sum: "$monthsOverdue" } },
  });
}

// ---------------------------------------------------------------------------
// Collection reports
// ---------------------------------------------------------------------------

export async function paymentMethodReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  const apartmentIds = await resolveApartmentIds(query, scope);
  const match: Record<string, any> = { ...scopeMatch(scope), ...apartmentFilter(apartmentIds), status: "CONFIRMED" };
  const paidAt = paidAtMatch(query);
  if (paidAt) match.paidAt = paidAt;
  const pipeline: any[] = [
    { $match: match },
    { $group: { _id: "$method", count: { $sum: 1 }, collected: { $sum: "$amount" } } },
    { $project: { _id: 0, method: "$_id", count: 1, collected: 1 } },
  ];
  return paginate(PaymentModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["method", "count", "collected"], { collected: -1 }),
    totalsSpec: { _id: null, count: { $sum: "$count" }, collected: { $sum: "$collected" } },
  });
}

export async function dailyCollectionReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  const apartmentIds = await resolveApartmentIds(query, scope);
  const match: Record<string, any> = { ...scopeMatch(scope), ...apartmentFilter(apartmentIds), status: "CONFIRMED" };
  const paidAt = paidAtMatch(query);
  match.paidAt = paidAt || { $gte: new Date(Date.now() - 30 * 86_400_000) };
  const pipeline: any[] = [
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$paidAt", timezone: "Asia/Dhaka" } },
        cash: { $sum: { $cond: [{ $eq: ["$method", "CASH"] }, "$amount", 0] } },
        bank: { $sum: { $cond: [{ $eq: ["$method", "BANK"] }, "$amount", 0] } },
        wallet: { $sum: { $cond: [{ $eq: ["$method", "MOBILE_WALLET"] }, "$amount", 0] } },
        online: { $sum: { $cond: [{ $eq: ["$method", "ONLINE"] }, "$amount", 0] } },
        total: { $sum: "$amount" },
        count: { $sum: 1 },
      },
    },
    { $project: { _id: 0, date: "$_id", cash: 1, bank: 1, wallet: 1, online: 1, total: 1, count: 1 } },
  ];
  return paginate(PaymentModel, pipeline, {
    page: query.page,
    pageSize: query.pageSize,
    sort: sortFromQuery(query, ["date", "total", "count"], { date: -1 }),
    totalsSpec: { _id: null, cash: { $sum: "$cash" }, bank: { $sum: "$bank" }, wallet: { $sum: "$wallet" }, online: { $sum: "$online" }, total: { $sum: "$total" }, count: { $sum: "$count" } },
  });
}

// ---------------------------------------------------------------------------
// Apartment history
// ---------------------------------------------------------------------------

export async function apartmentHistoryReport(query: ReportQuery, scope: Record<string, unknown>): Promise<ReportRepoResult> {
  await connectDB();
  if (!query.apartmentId) throw new Error("APARTMENT_REQUIRED");
  const apartmentId = oid(query.apartmentId);
  const tenancies: any[] = await TenancyModel.find({ apartmentId, ...scopeMatch(scope) }).sort({ startDate: 1 }).lean();
  const tenancyIds = tenancies.map((tenancy) => tenancy._id);
  const profiles = await TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy) => tenancy.tenantProfileId) } }).select("fullName").lean();
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile.fullName]));

  const [invoices, payments] = await Promise.all([
    InvoiceModel.find({ tenancyId: { $in: tenancyIds } }).lean(),
    PaymentModel.find({ tenancyId: { $in: tenancyIds }, status: { $in: ["CONFIRMED", "REVERSED"] } }).lean(),
  ]);

  const events = [
    ...tenancies.map((tenancy) => ({
      date: tenancy.startDate,
      type: "TENANCY",
      tenant: profileById.get(String(tenancy.tenantProfileId)) || "—",
      description: tenancy.endDate ? `${new Date(tenancy.startDate).toISOString().slice(0, 10)} → ${new Date(tenancy.endDate).toISOString().slice(0, 10)}` : new Date(tenancy.startDate).toISOString().slice(0, 10),
      amount: 0,
      tenancyId: String(tenancy._id),
    })),
    ...invoices.map((invoice: any) => ({
      date: invoice.issuedAt || invoice.createdAt,
      type: "INVOICE",
      tenant: profileById.get(String(tenancies.find((tenancy) => String(tenancy._id) === String(invoice.tenancyId))?.tenantProfileId)) || "—",
      description: invoice.period,
      amount: invoice.total,
      tenancyId: String(invoice.tenancyId),
    })),
    ...payments.map((payment: any) => ({
      date: payment.paidAt,
      type: "PAYMENT",
      tenant: profileById.get(String(tenancies.find((tenancy) => String(tenancy._id) === String(payment.tenancyId))?.tenantProfileId)) || "—",
      description: payment.receiptNo || payment.method,
      amount: payment.amount,
      tenancyId: String(payment.tenancyId),
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const skip = (query.page - 1) * query.pageSize;
  return {
    rows: events.slice(skip, skip + query.pageSize),
    totalRows: events.length,
    totals: {
      amount: payments.reduce((sum, payment: any) => sum + payment.amount, 0),
      billed: invoices.reduce((sum, invoice: any) => sum + invoice.total, 0),
    },
  };
}
