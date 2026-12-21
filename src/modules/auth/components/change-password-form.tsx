"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/modules/auth/actions";
import { Button, Input, Label, Card, CardContent } from "@/components/ui/primitives";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null as any);
  return (
    <Card className="w-full max-w-md">
      <CardContent className="p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Change password</h1>
          <p className="mt-1 text-sm text-slate-600">For security, choose a new password before continuing.</p>
        </div>
        <form action={action} className="space-y-4">
          <div>
            <Label htmlFor="currentPassword">Current password</Label>
            <Input id="currentPassword" name="currentPassword" type="password" required />
          </div>
          <div>
            <Label htmlFor="newPassword">New password</Label>
            <Input id="newPassword" name="newPassword" type="password" minLength={8} required />
          </div>
          <div>
            <Label htmlFor="confirmPassword">Confirm new password</Label>
            <Input id="confirmPassword" name="confirmPassword" type="password" minLength={8} required />
          </div>
          {state && !state.ok && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Updating..." : "Update password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
