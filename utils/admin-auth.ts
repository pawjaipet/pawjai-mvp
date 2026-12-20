import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { activeFounder, founderContext, hasAdminSignIn } from "@/utils/admin-identity";
import { canAccessShelter } from "@/utils/admin-authorization";
import { getAdminCookieDomains } from "@/utils/admin-cookie-scope";
import { isSupabaseAuthCookieName } from "@/utils/supabase/auth-cookies";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";
import type { Database } from "@/types/database";

const ADMIN_GATE_COOKIE = "pawjai_admin_gate_unlocked";
const ADMIN_DRAFT_COOKIE = "pawjai_admin_draft_unlocked";
const ADMIN_GATE_COOKIE_PATHS = ["/", "/admin", "/booking"];
const ADMIN_DRAFT_COOKIE_PATHS = ["/", "/admindraft", "/booking"];

export type AdminAuthContext = {
  fullName: string | null;
  isGlobalAdmin: boolean;
  role: Extract<Database["public"]["Enums"]["app_role"], "admin" | "shelter_admin">;
  shelterIds: string[];
  userEmail: string | null;
  userId: string | null;
};

type AdminAuthContextOptions = {
  includePhraseGate?: boolean;
};

export function sanitizeAdminNextPath(value: string | null | undefined) {
  const fallback = "/admin";
  const candidate = String(value ?? "").trim();

  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }

  try {
    const parsed = new URL(candidate, "http://pawjai.local");
    if (parsed.origin !== "http://pawjai.local") return fallback;

    const pathname = parsed.pathname === "/admindraft" || parsed.pathname.startsWith("/admindraft/")
      ? parsed.pathname.replace(/^\/admindraft/, "/admin")
      : parsed.pathname;
    const allowed = ["/admin", "/booking"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );

    if (!allowed || pathname === "/admin/login") return fallback;

    return `${pathname}${parsed.search}` || fallback;
  } catch {
    return fallback;
  }
}

export function buildAdminLoginPath(nextPath = "/admin") {
  const params = new URLSearchParams();
  params.set("next", sanitizeAdminNextPath(nextPath));
  return `/admin/login?${params.toString()}`;
}

export async function getAdminAuthContext(options: AdminAuthContextOptions = {}): Promise<AdminAuthContext | null> {
  void options;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // A real staff session owns its lane even if this browser also has a stale
  // phrase-gate cookie from earlier PawJai admin work.
  if (user) {
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile && profile.role !== "shelter_admin" && activeFounder(user)) {
      const { data } = await supabase.auth.getClaims();
      const claims = data?.claims;
      if (claims?.sub === user.id && claims.session_id && await hasAdminSignIn(user, claims.session_id)) {
        return founderContext(user, profile.full_name);
      }
    }

    if (profile?.role === "shelter_admin") {
      const { data: memberships } = await admin
        .from("shelter_users")
        .select("shelter_id")
        .eq("profile_id", user.id)
        .in("role", ["owner", "staff"]);

      return {
        fullName: profile.full_name,
        isGlobalAdmin: false,
        role: profile.role,
        shelterIds: (memberships ?? []).map((membership) => membership.shelter_id),
        userEmail: user.email ?? null,
        userId: user.id,
      };
    }
  }

  return null;
}

export async function requireAdminWorkspace(nextPath = "/admin") {
  const context = await getAdminAuthContext();

  if (!context) {
    redirect(buildAdminLoginPath(nextPath));
  }

  return context;
}

export async function requireGlobalAdmin(nextPath = "/admin") {
  const context = await requireAdminWorkspace(nextPath);

  if (!context.isGlobalAdmin) {
    redirect(buildAdminLoginPath(nextPath));
  }

  return context;
}

async function redirectShelterAccountToPortal(context: AdminAuthContext): Promise<never> {
  const { getShelterPortalTarget } = await import("@/utils/shelter-portal");
  redirect(await getShelterPortalTarget(context) ?? "/shelter");
}

export async function requireShelterAccess(shelterId: string, nextPath = "/admin") {
  const context = await requireAdminWorkspace(nextPath);

  if (!canAccessShelter({ role: context.role, shelterIds: context.shelterIds, targetShelterId: shelterId })) {
    if (context.role === "shelter_admin") {
      await redirectShelterAccountToPortal(context);
    }

    redirect(buildAdminLoginPath(nextPath));
  }

  return context;
}

export async function isAdminGateOpen() {
  return (await getAdminAuthContext()) !== null;
}

export async function closeAdminGate() {
  const supabase = await createClient();
  const cookieStore = await cookies();
  const result = await supabase.auth.signOut({ scope: "local" }).catch(() => ({ error: true }));
  if (result.error) {
    // A failed remote logout may leave the browser authenticated.
    for (const cookie of cookieStore.getAll()) {
      if (isSupabaseAuthCookieName(cookie.name)) cookieStore.delete(cookie.name);
    }
  }
  const cookieDomains = await getAdminCookieDomains();
  for (const { name, paths } of [
    { name: ADMIN_GATE_COOKIE, paths: ADMIN_GATE_COOKIE_PATHS },
    { name: ADMIN_DRAFT_COOKIE, paths: ADMIN_DRAFT_COOKIE_PATHS },
  ]) {
    for (const path of paths) {
      for (const domain of cookieDomains) {
        cookieStore.set({
          ...(domain ? { domain } : {}),
          httpOnly: true,
          maxAge: 0,
          name,
          path,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          value: "",
        });
      }
    }
  }
  return !result.error;
}

export async function openAdminGate() {
  await closeAdminGate();
}

export function validateAdminPassphrase(phrase: string) {
  void phrase;
  return false;
}
