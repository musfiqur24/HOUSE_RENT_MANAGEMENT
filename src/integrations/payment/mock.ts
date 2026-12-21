import type { PaymentGateway } from "./gateway";

/** Mock gateway for development: accepts a card-free checkout and confirms synchronously. */
export const mockGateway: PaymentGateway = {
  async createPayment(input) {
    return {
      paymentUrl: `/portal/pay/mock-checkout?order=${encodeURIComponent(input.tenancyId)}&amount=${input.amount}`,
      gatewayOrderId: `MOCK-${Date.now()}`,
    };
  },
  async verifyPayment(input) {
    return { verified: true, amount: 0, reference: input.gatewayOrderId, signatureValid: true };
  },
  async handleWebhook() {
    return { ok: true };
  },
};
