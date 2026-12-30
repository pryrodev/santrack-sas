import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const EMAIL_OTP_TYPES: EmailOtpType[] = ["email", "signup", "invite", "magiclink", "recovery", "email_change"];

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = url.searchParams.get("next");
  const supabase = await createClient();

  let error: { message: string } | null = null;
  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type && EMAIL_OTP_TYPES.includes(type as EmailOtpType)) {
    ({ error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    }));
  } else {
    error = { message: "The confirmation link is invalid or incomplete." };
  }

  if (error) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (type === "invite" || next === "/auth/setup-account") {
    return NextResponse.redirect(new URL("/auth/setup-account", request.url));
  }

  return NextResponse.redirect(new URL("/login", request.url));
}
