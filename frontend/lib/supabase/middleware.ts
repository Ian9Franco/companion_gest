import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ENV_CONFIG, isSupabaseConfigured } from "@/lib/supabase/config";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  if (!isSupabaseConfigured()) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    ENV_CONFIG.supabaseUrl,
    ENV_CONFIG.supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isAccountStatusPage =
    path === "/cuenta-pendiente" || path === "/cuenta-rechazada";
  const isAuthApi =
    path.startsWith("/api/signup-approval") ||
    path.startsWith("/api/giphy") ||
    path.startsWith("/api/media-control") ||
    path.startsWith("/api/open-path");

  const redirectWithCookies = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    const redirectResponse = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  };

  if (!user && isAccountStatusPage) {
    return redirectWithCookies("/");
  }

  if (user && !isAuthApi && !path.startsWith("/_next")) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("approval_status")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.approval_status === "pending" && path !== "/cuenta-pendiente") {
      return redirectWithCookies("/cuenta-pendiente");
    }
    if (profile?.approval_status === "rejected" && path !== "/cuenta-rechazada") {
      return redirectWithCookies("/cuenta-rechazada");
    }
    if (profile?.approval_status === "approved" && isAccountStatusPage) {
      return redirectWithCookies("/");
    }
  }

  return supabaseResponse;
}