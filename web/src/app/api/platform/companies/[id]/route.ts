import { NextResponse } from "next/server";
import { getCompanyDetail, getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "companies.read", context.permissions)) {
    return NextResponse.json({ error: "You do not have permission to view companies." }, { status: 403 });
  }
  if (!createAdminClient()) {
    return NextResponse.json({ error: "Platform data access is not configured." }, { status: 503 });
  }

  try {
    const { id } = await params;
    const company = await getCompanyDetail(id);
    if (!company) return NextResponse.json({ error: "Company not found." }, { status: 404 });
    return NextResponse.json(company);
  } catch (error) {
    console.error("Could not load platform company details.", error);
    return NextResponse.json({ error: "Could not load company details. Try again." }, { status: 500 });
  }
}
