"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, KeyRound, LogOut, UserRound } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button, Input, Label } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { updatePasswordAction, updateProfileAction } from "@/modules/profile/actions";
import { logoutAction } from "@/modules/auth/actions";
import { cn } from "@/lib/utils";

export type ProfileUser = {
  name: string;
  email: string;
  phone: string;
  role: "ADMIN" | "SUPER_ADMIN";
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function ProfileMenu({ user }: { user: ProfileUser }) {
  const [tab, setTab] = useState<"profile" | "password">("profile");
  const [profileState, profileAction, profilePending] = useActionState(updateProfileAction, null);
  const [passwordState, passwordAction, passwordPending] = useActionState(updatePasswordAction, null);
  const router = useRouter();

  useEffect(() => {
    if (profileState?.ok) router.refresh();
  }, [profileState, router]);

  return (
    <Modal
      title="Your profile"
      description="Update your details or change your password."
      triggerVariant="plain"
      triggerLabel="Open profile"
      triggerClassName="flex items-center gap-2 rounded-full p-1 pr-2 transition hover:bg-white/10"
      trigger={
        <span className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white ring-1 ring-white/20">
            {initials(user.name)}
          </span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block max-w-[12rem] truncate text-sm font-medium text-white">{user.name}</span>
            <span className="block text-[11px] text-white/60">{user.role === "SUPER_ADMIN" ? "Super admin" : "Admin"}</span>
          </span>
          <ChevronDown className="hidden h-3.5 w-3.5 text-white/50 sm:block" />
        </span>
      }
    >
      <div className="mb-5 flex gap-1 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setTab("profile")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
            tab === "profile" ? "bg-white text-brand-800 shadow-sm" : "text-slate-600 hover:text-slate-900"
          )}
        >
          <UserRound className="h-4 w-4" /> Profile
        </button>
        <button
          type="button"
          onClick={() => setTab("password")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
            tab === "password" ? "bg-white text-brand-800 shadow-sm" : "text-slate-600 hover:text-slate-900"
          )}
        >
          <KeyRound className="h-4 w-4" /> Password
        </button>
      </div>

      {tab === "profile" ? (
        <form action={profileAction} className="space-y-3">
          <div>
            <Label htmlFor="profile-name">Full name</Label>
            <Input id="profile-name" name="name" defaultValue={user.name} required />
          </div>
          <div>
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" name="email" type="email" defaultValue={user.email} placeholder="you@example.com" />
          </div>
          {user.role !== "SUPER_ADMIN" && (
            <div>
              <Label htmlFor="profile-phone">Phone number</Label>
              <Input id="profile-phone" name="phone" defaultValue={user.phone} placeholder="01XXXXXXXXX" />
            </div>
          )}
          {profileState && !profileState.ok && <p className="text-sm text-red-600">{profileState.error}</p>}
          {profileState?.ok && <p className="text-sm text-green-700">{profileState.message}</p>}
          <FormActions>
            <Button type="submit" loading={profilePending}>Save profile</Button>
          </FormActions>
        </form>
      ) : (
        <form action={passwordAction} className="space-y-3">
          <div>
            <Label htmlFor="current-password">Current password</Label>
            <Input id="current-password" name="currentPassword" type="password" required />
          </div>
          <div>
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" name="newPassword" type="password" minLength={8} required />
          </div>
          <div>
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input id="confirm-password" name="confirmPassword" type="password" minLength={8} required />
          </div>
          {passwordState && !passwordState.ok && <p className="text-sm text-red-600">{passwordState.error}</p>}
          {passwordState?.ok && <p className="text-sm text-green-700">{passwordState.message}</p>}
          <FormActions>
            <Button type="submit" loading={passwordPending}>Update password</Button>
          </FormActions>
        </form>
      )}

      <div className="mt-5 border-t border-slate-100 pt-3 lg:hidden">
        <form action={logoutAction}>
          <Button type="submit" variant="ghost" className="w-full text-red-600 hover:bg-red-50">
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </form>
      </div>
    </Modal>
  );
}
