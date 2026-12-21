import { Badge } from "@/components/ui/primitives";

const TONES: Record<string, "slate" | "green" | "amber" | "red" | "blue"> = {
  QUEUED: "slate",
  SENDING: "amber",
  SENT: "blue",
  DELIVERED: "green",
  FAILED: "red",
};

/** Compact SMS state for payment/receipt rows. Shows nothing when no SMS exists. */
export function SmsStatusBadge({ status }: { status?: string | null }) {
  if (!status) return null;
  return <Badge tone={TONES[status] ?? "slate"}>SMS {status}</Badge>;
}
