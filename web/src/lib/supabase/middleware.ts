import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { PATHNAME_HEADER, USER_ID_HEADER } from "./constants";

type CookieToSet = { name: string; value: string; options?: CookieOptions };

const MODULE_ROUTES: Array<{ prefixes: string[]; moduleKey: string }> = [
  { prefixes: ["/reports/ai", "/ai"], moduleKey: "ai_intelligence" },
  { prefixes: ["/sales", "/orders", "/pos"], moduleKey: "sales_management" },
  { prefixes: ["/customers"], moduleKey: "customer_management" },
  { prefixes: ["/loyalty"], moduleKey: "loyalty" },
  { prefixes: ["/purchases", "/suppliers", "/rfq", "/shipping"], moduleKey: "purchasing" },
  { prefixes: ["/finance"], moduleKey: "finance" },
  { prefixes: ["/reports"], moduleKey: "business_reporting" },
  { prefixes: ["/timesheets"], moduleKey: "workforce" },
  {
    prefixes: ["/products", "/categories", "/brands", "/units", "/unit-conversions", "/inventory-valuation", "/reservations", "/bins", "/variants", "/quality-holds", "/serials", "/bundles", "/barcodes", "/warehouse", "/locations", "/stock-movements", "/transfers", "/stocktake", "/replenishment"],
    moduleKey: "inventory_management",
  },
];

const FEATURE_ROUTES: Array<{ prefixes: string[]; moduleKey: string; featureKey: string; defaultEnabled: boolean }> = [
  { prefixes: ["/categories"], moduleKey: "inventory_management", featureKey: "category_management", defaultEnabled: false },
  { prefixes: ["/brands"], moduleKey: "inventory_management", featureKey: "brand_management", defaultEnabled: false },
  { prefixes: ["/units"], moduleKey: "inventory_management", featureKey: "unit_management", defaultEnabled: false },
  { prefixes: ["/bundles"], moduleKey: "inventory_management", featureKey: "product_bundles", defaultEnabled: false },
  { prefixes: ["/barcodes"], moduleKey: "inventory_management", featureKey: "barcode_labels", defaultEnabled: false },
  { prefixes: ["/locations"], moduleKey: "inventory_management", featureKey: "warehouse_locations", defaultEnabled: false },
  { prefixes: ["/stocktake"], moduleKey: "inventory_management", featureKey: "stocktakes", defaultEnabled: true },
  { prefixes: ["/transfers"], moduleKey: "inventory_management", featureKey: "stock_transfers", defaultEnabled: true },
  { prefixes: ["/stock-movements"], moduleKey: "inventory_management", featureKey: "stock_history", defaultEnabled: true },
  { prefixes: ["/products/import"], moduleKey: "inventory_management", featureKey: "bulk_import", defaultEnabled: true },
  { prefixes: ["/replenishment"], moduleKey: "inventory_management", featureKey: "replenishment_planning", defaultEnabled: false },
  { prefixes: ["/unit-conversions"], moduleKey: "inventory_management", featureKey: "unit_conversions", defaultEnabled: false },
  { prefixes: ["/inventory-valuation"], moduleKey: "inventory_management", featureKey: "inventory_valuation", defaultEnabled: false },
  { prefixes: ["/reservations"], moduleKey: "inventory_management", featureKey: "stock_reservations", defaultEnabled: false },
  { prefixes: ["/bins"], moduleKey: "inventory_management", featureKey: "bin_locations", defaultEnabled: false },
  { prefixes: ["/variants"], moduleKey: "inventory_management", featureKey: "product_variants", defaultEnabled: false },
  { prefixes: ["/quality-holds"], moduleKey: "inventory_management", featureKey: "quality_control", defaultEnabled: false },
  { prefixes: ["/serials"], moduleKey: "inventory_management", featureKey: "serial_tracking", defaultEnabled: false },
];

function requiredModule(pathname: string) {
  return MODULE_ROUTES.find(({ prefixes }) =>
    prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  )?.moduleKey;
}

function requiredFeature(pathname: string) {
  return FEATURE_ROUTES.find(({ prefixes }) =>
    prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  );
}

function redirectWithCookies(request: NextRequest, cookies: CookieToSet[], moduleKey: string, featureKey?: string) {
  const url = request.nextUrl.clone();
  url.pathname = "/module-unavailable";
  url.search = "";
  url.searchParams.set("module", moduleKey);
  if (featureKey) url.searchParams.set("feature", featureKey);
  const response = NextResponse.redirect(url);
  cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
  return response;
}

/** Public routes reachable without an authenticated session. */
const PUBLIC_PREFIXES = ["/login", "/register", "/auth"];

/**
 * Refreshes the Supabase auth session on every request and gates the app:
 * unauthenticated users are redirected to /login (except on public routes).
 */
export async function updateSession(request: NextRequest) {
  // Clone the incoming headers and strip any client-supplied user-id header so a
  // caller can never spoof identity — only this middleware may set it.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(USER_ID_HEADER);
  requestHeaders.delete(PATHNAME_HEADER);

  // If Supabase isn't configured yet, don't gate anything (design-preview mode).
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !supabaseKey) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Collect any cookies Supabase refreshes during getUser() so we can attach
  // them to the final response once, instead of rebuilding it mid-flight.
  const refreshedCookies: CookieToSet[] = [];

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          refreshedCookies.push(...cookiesToSet);
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Forward the validated id downstream so Server Components can resolve the
  // active org without a second auth.getUser() round-trip.
  if (user) {
    requestHeaders.set(USER_ID_HEADER, user.id);
    requestHeaders.set(PATHNAME_HEADER, pathname);
    const moduleKey = requiredModule(pathname);
    const feature = requiredFeature(pathname);
    if (moduleKey) {
      const { data: membership, error: membershipError } = await supabase
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (membershipError) return redirectWithCookies(request, refreshedCookies, moduleKey, feature?.featureKey);
      if (membership) {
        const { data: moduleAccess, error: moduleError } = await supabase
          .from("organization_modules")
          .select("enabled")
          .eq("organization_id", membership.organization_id)
          .eq("module_key", moduleKey)
          .maybeSingle();
        if (moduleError || !moduleAccess?.enabled) {
          return redirectWithCookies(request, refreshedCookies, moduleKey);
        }
        if (feature) {
          const [featureAccess, featureCatalog] = await Promise.all([
            supabase
              .from("organization_module_features")
              .select("enabled")
              .eq("organization_id", membership.organization_id)
              .eq("module_key", feature.moduleKey)
              .eq("feature_key", feature.featureKey)
              .maybeSingle(),
            supabase
              .from("platform_module_features")
              .select("default_enabled")
              .eq("module_key", feature.moduleKey)
              .eq("feature_key", feature.featureKey)
              .maybeSingle(),
          ]);
          const isMissingFeatureTable = (error: { code?: string } | null) =>
            error?.code === "42P01" || error?.code === "PGRST205";
          const featureReadFailed = [featureAccess.error, featureCatalog.error]
            .some((error) => error && !isMissingFeatureTable(error));
          const defaultEnabled = featureCatalog.data?.default_enabled ?? feature.defaultEnabled;
          const enabled = featureAccess.data?.enabled ?? defaultEnabled;
          if (featureReadFailed || !enabled) {
            return redirectWithCookies(request, refreshedCookies, moduleKey, feature.featureKey);
          }
        }
      }
    }
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  refreshedCookies.forEach(({ name, value, options }) =>
    response.cookies.set(name, value, options),
  );
  return response;
}
