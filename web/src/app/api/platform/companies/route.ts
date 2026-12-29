import { NextResponse } from "next/server";
import { getCompanies, getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "companies.read")) {
    return NextResponse.json({ error: "You do not have permission to view companies." }, { status: 403 });
  }
  if (!createAdminClient()) {
    return NextResponse.json({ error: "Platform data access is not configured." }, { status: 503 });
  }

  try {
    return NextResponse.json(await getCompanies());
  } catch {
    return NextResponse.json({ error: "Could not load platform companies. Try again." }, { status: 500 });
  }
}
