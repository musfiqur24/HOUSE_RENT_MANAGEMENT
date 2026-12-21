import { describe, expect, it } from "vitest";
import { assertOwner, canAccessOwner, ownerFilter } from "@/lib/access";

const admin = { sub: "admin-A", role: "ADMIN" as const };
const otherAdmin = { sub: "admin-B", role: "ADMIN" as const };
const superAdmin = { sub: "super", role: "SUPER_ADMIN" as const };
const tenant = { sub: "tenant-1", role: "TENANT" as const };

describe("workspace access scope", () => {
  it("restricts an admin to their own ownerId", () => {
    expect(ownerFilter(admin)).toEqual({ ownerId: "admin-A" });
  });

  it("does not restrict the super admin", () => {
    expect(ownerFilter(superAdmin)).toEqual({});
  });

  it("rejects tenant sessions from admin scoping", () => {
    expect(() => ownerFilter(tenant)).toThrowError(expect.objectContaining({ code: "FORBIDDEN", status: 403 }));
  });

  it("throws when an admin touches another admin's record", () => {
    expect(() => assertOwner(admin, "admin-B")).toThrowError(expect.objectContaining({ code: "FORBIDDEN", status: 403 }));
  });

  it("allows an admin to touch their own record", () => {
    expect(() => assertOwner(admin, "admin-A")).not.toThrow();
  });

  it("allows the super admin to touch any workspace", () => {
    expect(() => assertOwner(superAdmin, "admin-B")).not.toThrow();
  });

  it("canAccessOwner mirrors assertOwner without throwing", () => {
    expect(canAccessOwner(admin, "admin-A")).toBe(true);
    expect(canAccessOwner(admin, "admin-B")).toBe(false);
    expect(canAccessOwner(otherAdmin, "admin-A")).toBe(false);
    expect(canAccessOwner(superAdmin, "admin-B")).toBe(true);
  });
});
