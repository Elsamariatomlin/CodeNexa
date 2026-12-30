import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getCanonicalSiteOrigin,
  verifySameOrigin,
} from "@/lib/security/origin";

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: "FORBIDDEN_ORIGIN", message: originCheck.reason },
      { status: 403 }
    );
  }

  const origin = getCanonicalSiteOrigin(request.url);

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }

  revalidatePath("/", "layout");
  return NextResponse.redirect(`${origin}/login?message=signed_out`, {
    status: 303,
  });
}
