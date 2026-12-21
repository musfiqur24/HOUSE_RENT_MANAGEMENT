"use client";
import { useState } from "react";
import { Button, Input, Label } from "@/components/ui/primitives";

export function PayNowForm() {
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Payment failed");
      setStatus(`Checkout created: ${data.gatewayOrderId}. In this demo, the mock gateway confirms via webhook.`);
    } catch (err: any) {
      setStatus(err.message || "Payment failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <Label htmlFor="amount">Amount to pay</Label>
        <Input id="amount" name="amount" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </div>
      {status && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{status}</p>}
      <Button type="submit" disabled={busy}>{busy ? "Processing..." : "Pay now"}</Button>
    </form>
  );
}
