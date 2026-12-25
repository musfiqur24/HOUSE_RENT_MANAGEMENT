"use client";

import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useActionToast } from "@/components/ui/toast";
import { Button, Input, Label, NumberInput, Textarea } from "@/components/ui/primitives";
import { updateTenantProfileAction } from "@/modules/tenancies/actions";

export type TenantProfileValues = {
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  address: string;
  occupation: string;
  familyMembers: number | string;
  emergencyName: string;
  emergencyPhone: string;
  emergencyRelation: string;
  notes: string;
};

/** Edits only the tenant's personal details. Rent, charges and billing dates stay unchanged. */
export function EditTenantProfileDialog({ tenancyId, profile }: { tenancyId: string; profile: TenantProfileValues }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateTenantProfileAction, null);
  useActionToast(state, { onSuccess: () => setOpen(false) });
  const formId = `tenant-profile-${tenancyId}`;

  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [nationalId, setNationalId] = useState(profile.nationalId);
  const [address, setAddress] = useState(profile.address);
  const [occupation, setOccupation] = useState(profile.occupation);
  const [familyMembers, setFamilyMembers] = useState(String(profile.familyMembers ?? 1));
  const [emergencyName, setEmergencyName] = useState(profile.emergencyName);
  const [emergencyPhone, setEmergencyPhone] = useState(profile.emergencyPhone);
  const [emergencyRelation, setEmergencyRelation] = useState(profile.emergencyRelation);
  const [notes, setNotes] = useState(profile.notes);

  const dirty =
    fullName !== profile.fullName ||
    phone !== profile.phone ||
    email !== profile.email ||
    nationalId !== profile.nationalId ||
    address !== profile.address ||
    occupation !== profile.occupation ||
    familyMembers !== String(profile.familyMembers ?? 1) ||
    emergencyName !== profile.emergencyName ||
    emergencyPhone !== profile.emergencyPhone ||
    emergencyRelation !== profile.emergencyRelation ||
    notes !== profile.notes;

  return (
    <Modal
      title="Edit tenant details"
      description="Personal details only. Rent, charges and billing dates cannot be changed here."
      trigger={
        <>
          <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Edit profile
        </>
      }
      triggerVariant="secondary"
      triggerClassName="min-h-9 px-3 py-1.5 text-xs"
      size="lg"
      sheetOnMobile
      open={open}
      onOpenChange={setOpen}
      dirty={dirty}
      footer={({ close }) => (
        <>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending} disabled={!dirty || pending}>
            Save changes
          </Button>
        </>
      )}
    >
      <form id={formId} action={action} className="space-y-3">
        <input type="hidden" name="tenancyId" value={tenancyId} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${formId}-fullName`}>Full name</Label>
            <Input id={`${formId}-fullName`} name="fullName" required value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-phone`}>Phone (login ID)</Label>
            <Input id={`${formId}-phone`} name="phone" type="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-email`}>Email</Label>
            <Input id={`${formId}-email`} name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-nationalId`}>National ID / Passport</Label>
            <Input id={`${formId}-nationalId`} name="nationalId" value={nationalId} onChange={(event) => setNationalId(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-address`}>Permanent address</Label>
            <Input id={`${formId}-address`} name="address" value={address} onChange={(event) => setAddress(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-occupation`}>Occupation</Label>
            <Input id={`${formId}-occupation`} name="occupation" value={occupation} onChange={(event) => setOccupation(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-emergencyName`}>Emergency contact name</Label>
            <Input id={`${formId}-emergencyName`} name="emergencyName" value={emergencyName} onChange={(event) => setEmergencyName(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-emergencyPhone`}>Emergency contact phone</Label>
            <Input id={`${formId}-emergencyPhone`} name="emergencyPhone" type="tel" value={emergencyPhone} onChange={(event) => setEmergencyPhone(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-emergencyRelation`}>Emergency relation</Label>
            <Input id={`${formId}-emergencyRelation`} name="emergencyRelation" value={emergencyRelation} onChange={(event) => setEmergencyRelation(event.target.value)} />
          </div>
          <div>
            <Label htmlFor={`${formId}-familyMembers`}>Family members</Label>
            <NumberInput id={`${formId}-familyMembers`} name="familyMembers" min={0} value={familyMembers} onChange={(event) => setFamilyMembers(event.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor={`${formId}-notes`}>Notes</Label>
            <Textarea id={`${formId}-notes`} name="notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
        </div>
        <p className="text-xs text-ink-muted">
          Changing the phone number changes the tenant&apos;s login ID — they will need to sign in again with the new number.
        </p>
        
        
      </form>
    </Modal>
  );
}
