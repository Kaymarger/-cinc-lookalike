export type OfficeGate = "public" | "api" | "page" | "open";

const PUBLIC_PAGES = new Set(["/agent/login", "/agent/forgot", "/agent/reset"]);

const PUBLIC_APIS = new Set([
  "/api/office/login",
  "/api/agent/login",
  "/api/agent/forgot",
  "/api/agent/reset",
]);

/** Screens that render the office shell. The consumer /dashboard page is not one of them. */
const OFFICE_PAGES = [
  "/agent",
  "/dashboard/spa",
  "/dashboard/sellersuite",
  "/dashboard/landing",
  "/dashboard/settings",
  "/dashboard/pages",
  "/dashboard/reports",
  "/account/ai-seo",
];

function pathOf(pathname: string): string {
  const path = (pathname || "/").split("?")[0] || "/";
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

function isOfficePage(path: string): boolean {
  return OFFICE_PAGES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Screens that mount the office shell. Each one must redirect when there is no session. */
export const OFFICE_SHELL_PATHS = [
  "/agent",
  "/agent/leads",
  "/dashboard/spa",
  "/dashboard/spa/deals",
  "/dashboard/landing",
  "/dashboard/sellersuite",
  "/dashboard/sellersuite/seller",
  "/dashboard/settings",
  "/dashboard/settings/billing",
  "/dashboard/settings/customfields",
  "/dashboard/settings/dialer",
  "/dashboard/settings/search",
  "/dashboard/settings/theme",
  "/dashboard/settings/ai-seo",
  "/dashboard/pages/home",
  "/dashboard/pages/about",
  "/dashboard/reports/adwordsmetrics",
  "/account/ai-seo",
] as const;

/** How the auth proxy treats a request. Login stays public. Everything else in the office requires a session. */
export function officeGate(pathname: string, method = "GET"): OfficeGate {
  const path = pathOf(pathname);
  if (PUBLIC_PAGES.has(path) || PUBLIC_APIS.has(path)) return "public";
  if (path === "/api/office" || path.startsWith("/api/office/")) return "api";
  if (path.startsWith("/api/leads/")) return "api";
  if (path === "/api/leads" && (method === "GET" || method === "HEAD")) return "api";
  if (isOfficePage(path)) return "page";
  return "open";
}
