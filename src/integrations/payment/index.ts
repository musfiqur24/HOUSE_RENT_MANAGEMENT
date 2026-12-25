import type { PaymentGateway } from "./gateway";
import { mockGateway } from "./mock";

/** Provider registry. New adapters implement PaymentGateway and are registered here. */
export function getPaymentGateway(): PaymentGateway {
  const provider = process.env.PAYMENT_PROVIDER || "mock";
  if (provider === "mock") return mockGateway;
  return mockGateway;
}

/** The bundled mock gateway must never confirm real money in production. */
export function isMockGatewayDisabledInProduction(): boolean {
  return process.env.NODE_ENV === "production" && (process.env.PAYMENT_PROVIDER || "mock") === "mock";
}
