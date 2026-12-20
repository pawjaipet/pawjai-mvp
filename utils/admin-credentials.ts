import "server-only";

import { randomUUID } from "node:crypto";
import { createClient as createSupabaseClient, type User } from "@supabase/supabase-js";
import { logAdminAuditEvent } from "@/utils/admin-audit";
import { activeFounder, founderContext, founderGrant, founderProfile } from "@/utils/admin-identity";
import { assertRateLimit, getRequestIdentifier } from "@/utils/rate-limit";
import { createAdminClient } from "@/utils/supabase/admin";
import { getSupabaseEnv } from "@/utils/supabase/config";

export type AccountResult = { error?: string; redirectTo?: string; success?: string };

export function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export function adminEmail(form: FormData) {
  const email = field(form, "email").trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) ? email : "";
}

export function validPassphrase(password: string) {
  return Buffer.byteLength(password) <= 72 && [...password.trim()].length >= 15;
}

export function passwordError(form: FormData) {
  const password = field(form, "password");
  if (!validPassphrase(password)) {
    return "Use at least 15 characters, up to 72 bytes. Spaces inside a passphrase are welcome.";
  }
  if (password !== field(form, "confirmPassword")) return "The new passwords do not match.";
  if (password === field(form, "currentPassword")) return "Choose a different password.";
  return null;
}

// Check credentials away from the browser session. A denied attempt must
// never replace an existing user or send a recovery token to the browser.
export function credentialClient() {
  const { supabaseKey, supabaseUrl } = getSupabaseEnv();
  return createSupabaseClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function allowAttempt(action: string, email: string, limit: number) {
  try {
    const ip = await getRequestIdentifier();
    const windowSeconds = 15 * 60;
    await assertRateLimit({ action: "admin." + action + ".ip", identifier: ip, limit: limit * 4, windowSeconds, required: true });
    await assertRateLimit({ action: "admin." + action, identifier: email, limit, windowSeconds, required: true });
    return true;
  } catch {
    return false;
  }
}

// Only called with the user returned by password reauthentication or email
// verification. Rotate the session binding together with the password so a
// previous token cannot access HQ even while it is still valid on the site.
export async function savePassword(user: User, password: string): Promise<AccountResult> {
  const grant = founderGrant(user);
  if (!grant || !user.email_confirmed_at) return { error: "Verify your admin email first." };
  const profile = await founderProfile(user, true);
  if (!profile) return { error: "This account cannot use PawJai Admin." };
  const { data, error } = await createAdminClient().auth.admin.updateUserById(user.id, {
    password,
    app_metadata: { pawjai_admin_setup: { grant, version: randomUUID() } },
  });
  if (error || !data.user || !activeFounder(data.user)) {
    return { error: "We couldn’t save that password. Try a different passphrase or request a new code." };
  }
  await logAdminAuditEvent({
    action: activeFounder(user) ? "admin.password_changed" : "admin.password_set",
    context: founderContext(user, profile.full_name),
    metadata: { email: user.email ?? null },
  });
  return { success: "Password saved. Sign in with your new password." };
}

export function usesSupabaseMail() {
  return !process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === "re_xxxxxxxxx";
}
