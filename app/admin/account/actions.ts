"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { closeAdminGate, requireGlobalAdmin } from "@/utils/admin-auth";
import { logAdminAuditEvent } from "@/utils/admin-audit";
import {
  adminEmail, allowAttempt, credentialClient, field, passwordError, savePassword, type AccountResult,
} from "@/utils/admin-credentials";
import { accountForEmail, activeFounder, founderProfile, ownerEmail } from "@/utils/admin-identity";
import { createAdminClient } from "@/utils/supabase/admin";

const accountPath = "/admin/account";
const denied = { error: "Check your current password and account permissions, then try again." };

async function reauthenticate(form: FormData, ownerOnly: boolean) {
  const context = await requireGlobalAdmin(accountPath);
  const email = context.userEmail?.toLowerCase();
  const password = field(form, "currentPassword");
  if (!email || !password || Buffer.byteLength(password) > 72) return null;
  if (ownerOnly && email !== ownerEmail()) return null;
  if (!await allowAttempt("reauth", email, 8)) return null;

  const check = credentialClient();
  const { data: { user }, error } = await check.auth.signInWithPassword({ email, password });
  if (error || !user) return null;
  await check.auth.signOut({ scope: "local" });
  if (user.id !== context.userId || !activeFounder(user) || user.email?.toLowerCase() !== email) return null;
  return { context, user };
}

export async function changeAdminPassword(form: FormData): Promise<AccountResult> {
  const validation = passwordError(form);
  if (validation) return { error: validation };
  const auth = await reauthenticate(form, false);
  if (!auth) return denied;
  const result = await savePassword(auth.user, field(form, "password"));
  if (result.error) return result;
  await closeAdminGate();
  return { redirectTo: "/admin/login?changed=1" };
}

export async function addFounder(form: FormData): Promise<AccountResult> {
  const email = adminEmail(form);
  if (!email || email === ownerEmail()) return { error: "Enter a different founder’s email address." };
  const auth = await reauthenticate(form, true);
  if (!auth) return denied;

  const admin = createAdminClient();
  const existing = await accountForEmail(email);
  if (existing?.app_metadata.pawjai_admin_grant) {
    return { error: "This account already has approval. The founder can request a code from the login page." };
  }
  if (existing && (!existing.email_confirmed_at || !await founderProfile(existing, true))) {
    return { error: "Use a verified personal account or a new email. Shelter accounts cannot be added." };
  }

  // Approval alone is not activation. Never assign a founder's password or
  // mark a mailbox verified. The founder must complete setup in their inbox.
  const approval = { pawjai_admin_grant: { email, id: randomUUID() }, pawjai_admin_setup: null };
  const { data, error } = existing
    ? await admin.auth.admin.updateUserById(existing.id, { app_metadata: approval })
    : await admin.auth.admin.createUser({ email, email_confirm: false, app_metadata: approval });
  if (error || !data.user) return { error: "The founder could not be added. Check the email and try again." };

  await logAdminAuditEvent({
    action: "admin.founder_approved",
    context: auth.context,
    targetId: data.user.id,
    metadata: { email, approved_by: auth.context.userEmail },
  });
  return { success: "Approved. Ask the founder to set their password on the admin sign-in page." };
}

export async function removeFounder(form: FormData): Promise<AccountResult> {
  const auth = await reauthenticate(form, true);
  if (!auth) return denied;
  const id = field(form, "id");
  if (id === auth.user.id || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return denied;
  const admin = createAdminClient();
  const { data: { user }, error } = await admin.auth.admin.getUserById(id);
  if (error || !user || user.email?.toLowerCase() === ownerEmail() || !user.app_metadata.pawjai_admin_grant) {
    return { error: "This founder is no longer listed." };
  }

  const result = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { pawjai_admin_grant: null, pawjai_admin_setup: null },
  });
  if (result.error) return { error: "Access could not be removed. Please try again." };
  await logAdminAuditEvent({
    action: "admin.founder_removed",
    context: auth.context,
    targetId: user.id,
    metadata: { email: user.email ?? null, removed_by: auth.context.userEmail },
  });
  return { success: "Founder access removed. Their public account is unchanged." };
}

export async function signOutAdmin() {
  const context = await requireGlobalAdmin();
  const revoked = await closeAdminGate();
  await logAdminAuditEvent({
    action: revoked ? "admin.sign_out" : "admin.local_sign_out",
    context,
    metadata: { email: context.userEmail },
  });
  redirect("/admin/login");
}
