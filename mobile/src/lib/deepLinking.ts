/**
 * Deep links are untrusted input. Only internal app paths we own are accepted;
 * the server still authorizes every fetched resource.
 */
const ALLOWED_PATTERNS = [/^\/portal\//, /^\/admin\//, /^\/i\/[A-Za-z0-9_-]{20,}$/];

export function isAllowedDeepLink(link: string) {
  if (!link.startsWith("/") || link.startsWith("//")) return false;
  return ALLOWED_PATTERNS.some((pattern) => pattern.test(link));
}

export function normalizeDeepLink(link: string) {
  return isAllowedDeepLink(link) ? link : null;
}

/**
 * Maps server deep links (written for the web app) onto Expo Router routes.
 * Unknown web paths fall back to the role's home tab; external URLs return null.
 */
export function mapWebLinkToMobileRoute(link: string): string | null {
  if (!link.startsWith("/") || link.startsWith("//")) return null;
  const parts = link.split("?")[0].split("/").filter(Boolean);
  if (parts[0] === "i" && parts[1]) return `/i/${parts[1]}`;
  if (parts[0] === "portal") {
    if (parts[1] === "invoices" && parts[2]) return `/(tenant)/invoices/${parts[2]}`;
    if (parts[1] === "announcements" && parts[2]) return `/(tenant)/announcements/${parts[2]}`;
    if (parts[1] === "payments") return "/(tenant)/(tabs)/payments";
    if (parts[1] === "notifications") return "/(tenant)/(tabs)/notifications";
    return "/(tenant)/(tabs)";
  }
  if (parts[0] === "admin") {
    if (parts[1] === "payments" && parts[2]) return `/(admin)/payments/${parts[2]}`;
    if (parts[1] === "tenants" && parts[2]) return `/(admin)/tenants/${parts[2]}`;
    if (parts[1] === "reports") return "/(admin)/(tabs)/reports";
    if (parts[1] === "notifications") return "/(admin)/notifications";
    return "/(admin)/(tabs)";
  }
  return null;
}
