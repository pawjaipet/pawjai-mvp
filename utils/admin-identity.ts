import "server-only";

import { createHash } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import type { AdminAuthContext } from "@/utils/admin-auth";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

// Keep the existing verified mailbox as the owner. It still has to complete
// email setup and sign in through the same password flow as every founder.
export function ownerEmail() {
  return (process.env.PAWJAI_ADMIN_EMAIL || process.env.PAWJAI_ADMIN_GOOGLE_EMAIL || "pawjaipet@gmail.com")
    .trim().toLowerCase();
}

export function founderGrant(user: User): string | null {
  const email = user.email?.toLowerCase();
  if (!email || user.is_anonymous) return null;
  if (email === ownerEmail()) return "owner:" + email;
  const grant = user.app_metadata.pawjai_admin_grant;
  return grant?.email === email && typeof grant.id === "string" && grant.id ? grant.id : null;
}

export function activeFounder(user: User) {
  const grant = founderGrant(user);
  const setup = user.app_metadata.pawjai_admin_setup;
  return Boolean(grant && user.email_confirmed_at && setup?.grant === grant && setup.version);
}

export function founderContext(user: User, fullName: string | null): AdminAuthContext {
  return {
    fullName,
    isGlobalAdmin: true,
    role: "admin",
    shelterIds: [],
    userEmail: user.email ?? null,
    userId: user.id,
  };
}

// Tie entry to an audited password login. The session ID survives refreshes.
// Neither a public-site login nor a password recovery session has this record.
export function adminSessionRef(user: User, sessionId: string) {
  return createHash("sha256").update(JSON.stringify([user.id, user.app_metadata.pawjai_admin_setup.version, sessionId])).digest("hex");
}

export async function hasAdminSignIn(user: User, sessionId: string) {
  const { data, error } = await createAdminClient().from("admin_audit_events")
    .select("id")
    .eq("actor_profile_id", user.id)
    .eq("action", "admin.sign_in")
    .eq("target_id", adminSessionRef(user, sessionId))
    .limit(1)
    .maybeSingle();
  return !error && Boolean(data);
}

// Only the account management page and rate-limited setup requests need the
// directory. Never pass Supabase User objects or other adopters to the browser.
export async function* accountDirectory() {
  const admin = createAdminClient();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 500 });
    if (error) throw new Error("Could not load the admin directory.");
    yield* data.users;
    if (!data.nextPage) return;
  }
}

export async function accountForEmail(email: string) {
  for await (const user of accountDirectory()) {
    if (user.email?.toLowerCase() === email) return user;
  }
  return null;
}

export async function founderDirectory() {
  const founders = [];
  for await (const user of accountDirectory()) {
    const grant = user.app_metadata.pawjai_admin_grant;
    if (grant?.email && typeof grant.email === "string" && user.email !== ownerEmail()) {
      founders.push({ email: grant.email, id: user.id, active: activeFounder(user) });
    }
  }
  return founders;
}

// Never elevate the public profile's database privileges for HQ access.
// Shelter staff remain in their scoped workspace.
export async function founderProfile(user: User, createIfMissing = false) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("profiles")
    .select("id, full_name, role").eq("id", user.id).maybeSingle();
  if (error || data?.role === "shelter_admin") return null;
  if (data || !createIfMissing) return data;
  const result = await admin.from("profiles")
    .insert({ id: user.id, role: "adopter" }).select("id, full_name, role").single();
  return result.data;
}

// A link opened through the existing PKCE callback is accepted only for
// password setup, within five minutes of the verified email authentication.
export async function verifiedSetupUser() {
  const client = await createClient();
  const { data } = await client.auth.getClaims();
  const now = Math.floor(Date.now() / 1000);
  const verified = data?.claims.amr?.some(entry =>
    typeof entry !== "string" && (entry.method === "otp" || entry.method === "magiclink")
    && entry.timestamp <= now && entry.timestamp >= now - 300,
  );
  if (!verified) return null;
  const { data: { user } } = await client.auth.getUser();
  return user && data?.claims.sub === user.id && user.email_confirmed_at && founderGrant(user) ? user : null;
}
