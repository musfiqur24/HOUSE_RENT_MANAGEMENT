"use client";

import { useActionState } from "react";
import { loginAction } from "@/modules/auth/actions";
import { Button, Input, Label, Card, CardContent } from "@/components/ui/primitives";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null as any);

  return (
    <Card className="w-full max-w-md">
      <CardContent className="p-6 sm:p-8">
        <div className="mb-6">
          <p className="text-sm font-medium text-brand-700">Home Rental Management</p>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-600">Use your phone number and password.</p>
        </div>
        <form action={action} className="space-y-4">
          <div>
            <Label htmlFor="phone">Phone number</Label>
            <Input id="phone" name="phone" type="tel" autoComplete="username" required placeholder="01XXXXXXXXX" />
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          {state && !state.ok && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Signing in..." : "Sign in"}
          </Button>
        </form>
        <p className="mt-5 text-xs text-slate-500">
          Tenants: use the password provided by your admin. You will be asked to change it on first login.
        </p>
      </CardContent>
    </Card>
  );
}
