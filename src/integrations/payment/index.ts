import type { PaymentGateway } from "./gateway";
import { mockGateway } from "./mock";

/** Provider registry. New adapters implement PaymentGateway and are registered here. */
export function getPaymentGateway(): PaymentGateway {
  const provider = process.env.PAYMENT_PROVIDER || "mock";
  if (provider === "mock") return mockGateway;
  return mockGateway;
}
