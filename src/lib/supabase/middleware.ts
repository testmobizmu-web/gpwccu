import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

/**
 * Refreshes the Supabase auth session on every request AND enforces
 * role-based route protection at the edge (defence in depth alongside the
 * per-layout server checks and the database RLS policies).
 *
 * IMPORTANT: the Supabase SSR docs require that the same response object whose
 * cookies were set by `setAll` is the one returned. When we need to redirect we
 * therefore copy the freshly-set auth cookies onto the redirect response.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          supabaseResponse = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  // Do NOT run any logic between createServerClient and getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isAdminRoute = pathname.startsWith("/admin");
  const isPortalRoute = pathname.startsWith("/portal");

  // Helper: build a redirect that carries the refreshed auth cookies.
  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirect.cookies.set(cookie);
    });
    return redirect;
  };

  // Unauthenticated users may not touch protected areas.
  if (!user && (isAdminRoute || isPortalRoute)) {
    return redirectTo("/login");
  }

  // Authenticated users: enforce role separation on protected areas only.
  if (user && (isAdminRoute || isPortalRoute)) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role,is_active")
      .eq("id", user.id)
      .single();

    // Inactive users are blocked everywhere.
    if (!profile || profile.is_active === false) {
      return redirectTo("/login");
    }

    const isStaff = ["super_admin", "admin", "executive"].includes(
      profile.role,
    );

    // Members must not reach the admin portal.
    if (isAdminRoute && !isStaff) {
      return redirectTo("/portal/dashboard");
    }

    // Staff hitting the member portal are sent to the admin dashboard.
    if (isPortalRoute && isStaff) {
      return redirectTo("/admin/dashboard");
    }
  }

  return supabaseResponse;
}
