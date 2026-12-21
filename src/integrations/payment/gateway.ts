export interface CreatePaymentInput {
  amount: number; // minor units
  currency: string;
  tenancyId: string;
  invoiceId?: string;
  customerPhone: string;
  callbackUrl: string;
  returnUrl: string;
}
export interface CreatePaymentResult { paymentUrl: string; gatewayOrderId: string }
export interface VerifyPaymentInput { gatewayOrderId: string; payload?: unknown }
export interface VerifyPaymentResult { verified: boolean; amount?: number; reference?: string; signatureValid?: boolean }

export interface PaymentGateway {
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult>;
  handleWebhook(request: Request): Promise<{ ok: boolean; event?: VerifyPaymentResult; error?: string }>;
}
