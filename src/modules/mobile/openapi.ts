import { env } from "@/lib/env";

const envelope = (dataSchema: Record<string, unknown>) => ({
  type: "object",
  properties: { ok: { type: "boolean", const: true }, data: dataSchema, meta: { type: "object", additionalProperties: true } },
});

const errorResponse = {
  description: "Error envelope",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: {
          ok: { type: "boolean", const: false },
          error: {
            type: "object",
            properties: { code: { type: "string" }, message: { type: "string" }, details: { type: "array", items: { type: "object" } } },
          },
        },
      },
    },
  },
};

const jsonBody = (schema: Record<string, unknown>) => ({ required: true, content: { "application/json": { schema } } });
const dataResponse = (description: string, schema: Record<string, unknown> = { type: "object" }) => ({
  description,
  content: { "application/json": { schema: envelope(schema) } },
});
const bearer = [{ bearerAuth: [] }];

/** OpenAPI 3.1 contract for the Expo app. Served at /api/mobile/v1/docs outside production. */
export function getOpenApiDocument() {
  return {
    openapi: "3.1.0",
    info: {
      title: "Home Rental Mobile API",
      version: "1.0.0",
      description: "Versioned mobile API for the Expo app. Reuses the web services; errors use a consistent envelope and Accept-Language (en/bn).",
    },
    servers: [{ url: `${env.APP_URL.replace(/\/+$/, "")}/api/mobile/v1`, description: "Current deployment" }],
    tags: [{ name: "Auth" }, { name: "Tenant" }, { name: "Admin" }, { name: "Devices" }, { name: "Config" }],
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      schemas: {
        LoginRequest: {
          type: "object",
          required: ["identifier", "password", "deviceId"],
          properties: {
            identifier: { type: "string", example: "01712345678" },
            password: { type: "string" },
            deviceId: { type: "string" },
            platform: { type: "string", enum: ["android", "ios", "web"] },
            appVersion: { type: "string" },
            locale: { type: "string", enum: ["en", "bn"] },
          },
        },
        TokenPair: {
          type: "object",
          properties: {
            accessToken: { type: "string" },
            refreshToken: { type: "string" },
            accessExpiresIn: { type: "integer", example: 900 },
            refreshExpiresAt: { type: "string", format: "date-time" },
            user: { type: "object" },
          },
        },
        RefreshRequest: { type: "object", required: ["refreshToken", "deviceId"], properties: { refreshToken: { type: "string" }, deviceId: { type: "string" } } },
        PaymentStart: {
          type: "object",
          required: ["mode", "amount", "idempotencyKey"],
          properties: {
            mode: { type: "string", enum: ["ONLINE", "CLAIM"] },
            amount: { type: "number", example: 12000 },
            method: { type: "string", enum: ["CASH", "BANK", "MOBILE_WALLET", "ONLINE"] },
            invoiceId: { type: "string" },
            transactionId: { type: "string" },
            note: { type: "string" },
            proofUrl: { type: "string" },
            idempotencyKey: { type: "string" },
          },
        },
      },
    },
    paths: {
      "/app-config": { get: { tags: ["Config"], summary: "Public app bootstrap config", responses: { 200: dataResponse("App config") } } },
      "/auth/login": {
        post: {
          tags: ["Auth"],
          summary: "Sign in and receive an access + rotating refresh token",
          requestBody: jsonBody({ $ref: "#/components/schemas/LoginRequest" }),
          responses: { 200: dataResponse("Token pair", { $ref: "#/components/schemas/TokenPair" }), 401: errorResponse, 429: errorResponse },
        },
      },
      "/auth/refresh": {
        post: {
          tags: ["Auth"],
          summary: "Rotate the refresh token",
          requestBody: jsonBody({ $ref: "#/components/schemas/RefreshRequest" }),
          responses: { 200: dataResponse("New token pair"), 401: errorResponse },
        },
      },
      "/auth/logout": { post: { tags: ["Auth"], security: bearer, summary: "Revoke this device's sessions", responses: { 200: dataResponse("Logged out"), 401: errorResponse } } },
      "/auth/logout-all": { post: { tags: ["Auth"], security: bearer, summary: "Revoke all mobile sessions", responses: { 200: dataResponse("Logged out everywhere"), 401: errorResponse } } },
      "/auth/change-password": {
        post: {
          tags: ["Auth"],
          security: bearer,
          summary: "Change password (allowed while mustChangePassword)",
          requestBody: jsonBody({
            type: "object",
            required: ["currentPassword", "newPassword", "confirmPassword", "deviceId"],
            properties: { currentPassword: { type: "string" }, newPassword: { type: "string" }, confirmPassword: { type: "string" }, deviceId: { type: "string" } },
          }),
          responses: { 200: dataResponse("New token pair"), 400: errorResponse, 401: errorResponse },
        },
      },
      "/devices": {
        post: {
          tags: ["Devices"],
          security: bearer,
          summary: "Register/update a device and push token",
          requestBody: jsonBody({
            type: "object",
            required: ["deviceId", "platform"],
            properties: { deviceId: { type: "string" }, platform: { type: "string" }, pushToken: { type: "string" }, appVersion: { type: "string" }, locale: { type: "string" } },
          }),
          responses: { 200: dataResponse("Device registered"), 401: errorResponse },
        },
      },
      "/devices/{id}": { delete: { tags: ["Devices"], security: bearer, summary: "Remove a device", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Removed"), 404: errorResponse } } },
      "/me": {
        get: { tags: ["Tenant"], security: bearer, summary: "Current tenant, profile, apartment and lease", responses: { 200: dataResponse("Me"), 401: errorResponse, 403: errorResponse } },
        patch: { tags: ["Tenant"], security: bearer, summary: "Update contact/profile fields", requestBody: jsonBody({ type: "object" }), responses: { 200: dataResponse("Updated"), 400: errorResponse } },
      },
      "/me/tenancy": { get: { tags: ["Tenant"], security: bearer, summary: "Active tenancy, unit, rent and charges", responses: { 200: dataResponse("Tenancy") } } },
      "/me/locale": {
        post: {
          tags: ["Tenant"],
          security: bearer,
          summary: "Persist the app language on the user profile",
          requestBody: jsonBody({ type: "object", required: ["locale"], properties: { locale: { type: "string", enum: ["en", "bn"] } } }),
          responses: { 200: dataResponse("Saved locale") },
        },
      },
      "/me/summary": { get: { tags: ["Tenant"], security: bearer, summary: "Due, credit, overdue months, last payment, next due", responses: { 200: dataResponse("Summary") } } },
      "/me/invoices": { get: { tags: ["Tenant"], security: bearer, summary: "Paginated invoices", parameters: [{ name: "page", in: "query", schema: { type: "integer" } }, { name: "status", in: "query", schema: { type: "string" } }], responses: { 200: dataResponse("Invoices") } } },
      "/me/invoices/{id}": { get: { tags: ["Tenant"], security: bearer, summary: "Invoice with allocation details", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Invoice"), 404: errorResponse } } },
      "/me/invoices/{id}/pdf": { get: { tags: ["Tenant"], security: bearer, summary: "Invoice PDF (Bangla-safe)", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "application/pdf" }, 404: errorResponse } } },
      "/me/statement": { get: { tags: ["Tenant"], security: bearer, summary: "Month table + ledger page", responses: { 200: dataResponse("Statement") } } },
      "/me/statement/pdf": { get: { tags: ["Tenant"], security: bearer, summary: "Statement PDF", responses: { 200: { description: "application/pdf" } } } },
      "/me/payments": {
        get: { tags: ["Tenant"], security: bearer, summary: "Payment history with allocations", responses: { 200: dataResponse("Payments") } },
        post: { tags: ["Tenant"], security: bearer, summary: "Start online checkout or submit a manual claim", requestBody: jsonBody({ $ref: "#/components/schemas/PaymentStart" }), responses: { 201: dataResponse("Checkout or claim"), 400: errorResponse, 409: errorResponse } },
      },
      "/me/payments/{id}": { get: { tags: ["Tenant"], security: bearer, summary: "Payment status", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Payment") } } },
      "/me/payments/status": { get: { tags: ["Tenant"], security: bearer, summary: "Poll a gateway order (webhook is source of truth)", parameters: [{ name: "orderId", in: "query", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Gateway status") } } },
      "/me/notifications": { get: { tags: ["Tenant"], security: bearer, summary: "Notifications with unread count", responses: { 200: dataResponse("Notifications") } } },
      "/me/notifications/{id}/read": { post: { tags: ["Tenant"], security: bearer, summary: "Mark one as read", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Read") } } },
      "/me/notifications/read-all": { post: { tags: ["Tenant"], security: bearer, summary: "Mark all as read", responses: { 200: dataResponse("Read all") } } },
      "/me/announcements": { get: { tags: ["Tenant"], security: bearer, summary: "Announcements for the active tenancy", responses: { 200: dataResponse("Announcements") } } },
      "/me/announcements/{id}": { get: { tags: ["Tenant"], security: bearer, summary: "Announcement detail", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Announcement"), 404: errorResponse } } },
      "/me/uploads": { post: { tags: ["Tenant"], security: bearer, summary: "Upload payment proof (multipart, 5 MB)", responses: { 201: dataResponse("Upload"), 400: errorResponse } } },
      "/admin/dashboard": { get: { tags: ["Admin"], security: bearer, summary: "KPIs, charts and lists", responses: { 200: dataResponse("Dashboard"), 403: errorResponse } } },
      "/admin/payments": {
        get: { tags: ["Admin"], security: bearer, summary: "List payments/claims", responses: { 200: dataResponse("Payments") } },
        post: { tags: ["Admin"], security: bearer, summary: "Record a payment with optional allocation override", requestBody: jsonBody({ type: "object" }), responses: { 201: dataResponse("Recorded") } },
      },
      "/admin/payments/{id}": {
        get: {
          tags: ["Admin"],
          security: bearer,
          summary: "Payment detail with allocations and open invoices",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { 200: dataResponse("Payment"), 404: errorResponse },
        },
      },
      "/admin/payments/{id}/approve": { post: { tags: ["Admin"], security: bearer, summary: "Approve a claim with optional allocation override", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Approved") } } },
      "/admin/payments/{id}/reject": { post: { tags: ["Admin"], security: bearer, summary: "Reject a claim", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Rejected") } } },
      "/admin/tenants": { get: { tags: ["Admin"], security: bearer, summary: "Search/list tenancies", responses: { 200: dataResponse("Tenants") } } },
      "/admin/tenants/{id}": { get: { tags: ["Admin"], security: bearer, summary: "Tenant detail with statement", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Tenant"), 404: errorResponse } } },
      "/admin/apartments": { get: { tags: ["Admin"], security: bearer, summary: "List apartments", responses: { 200: dataResponse("Apartments") } } },
      "/admin/apartments/{id}": { get: { tags: ["Admin"], security: bearer, summary: "Apartment history and payment summary", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Apartment") } } },
      "/admin/announcements": {
        get: { tags: ["Admin"], security: bearer, summary: "Announcement history", responses: { 200: dataResponse("Announcements") } },
        post: { tags: ["Admin"], security: bearer, summary: "Create a bilingual targeted announcement", requestBody: jsonBody({ type: "object" }), responses: { 201: dataResponse("Created") } },
      },
      "/admin/reports/{type}": { get: { tags: ["Admin"], security: bearer, summary: "Run a report from the shared engine", parameters: [{ name: "type", in: "path", required: true, schema: { type: "string" } }], responses: { 200: dataResponse("Report"), 403: errorResponse } } },
      "/admin/reports": { get: { tags: ["Admin"], security: bearer, summary: "Localized report registry", responses: { 200: dataResponse("Report definitions") } } },
      "/admin/buildings": { get: { tags: ["Admin"], security: bearer, summary: "Buildings in the workspace (filter options)", responses: { 200: dataResponse("Buildings") } } },
      "/admin/reports/{type}/pdf": { get: { tags: ["Admin"], security: bearer, summary: "Report PDF (Bangla-safe)", parameters: [{ name: "type", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "application/pdf" } } } },
      "/admin/notifications": { get: { tags: ["Admin"], security: bearer, summary: "Admin notifications", responses: { 200: dataResponse("Notifications") } } },
    },
  } as const;
}
