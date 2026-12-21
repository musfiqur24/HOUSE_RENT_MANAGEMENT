"use client";
import { useActionState } from "react";
import { createAnnouncementAction } from "@/modules/notifications/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";

export function CreateAnnouncementForm() {
  const [state, action, pending] = useActionState(createAnnouncementAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required />
      </div>
      <div>
        <Label htmlFor="body">Message (markdown/plain text)</Label>
        <Textarea id="body" name="body" rows={5} required />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="targetType">Target</Label>
          <Select id="targetType" name="targetType" defaultValue="ALL">
            <option value="ALL">All tenants</option>
            <option value="BUILDING">Building</option>
            <option value="FLOOR">Floor</option>
            <option value="APARTMENTS">Specific apartments</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="targetIds">Target IDs (comma separated)</Label>
          <Input id="targetIds" name="targetIds" placeholder="Only for building/floor/apartments" />
        </div>
        <div>
          <Label htmlFor="publishAt">Publish at</Label>
          <Input id="publishAt" name="publishAt" type="datetime-local" />
        </div>
        <div>
          <Label htmlFor="expiresAt">Expires at</Label>
          <Input id="expiresAt" name="expiresAt" type="datetime-local" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sendSms" value="yes" /> Also send SMS</label>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Publishing..." : "Publish"}</Button>
    </form>
  );
}
