import { NextResponse } from "next/server";
import { getCompanyPage, getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "companies.read", context.permissions)) {
    return NextResponse.json({ error: "You do not have permission to view companies." }, { status: 403 });
  }
  if (!createAdminClient()) {
    return NextResponse.json({ error: "Platform data access is not configured." }, { status: 503 });
  }

  try {
    const params = new URL(request.url).searchParams;
    const pageIndex = Number(params.get("page") ?? 0);
    const pageSize = Number(params.get("size") ?? 10);
    const statusValue = params.get("status");
    const status = statusValue === "active" || statusValue === "suspended" ? statusValue : "all";
    const descending = params.get("desc") === "true";
    return NextResponse.json(await getCompanyPage({
      pageIndex,
      pageSize,
      search: params.get("search") ?? "",
      status,
      sort: params.get("sort") ?? "createdAt",
      descending,
    }));
  } catch {
    return NextResponse.json({ error: "Could not load platform companies. Try again." }, { status: 500 });
  }
}
