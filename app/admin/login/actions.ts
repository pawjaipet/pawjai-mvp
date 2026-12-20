"use server";

import { after } from "next/server";
import { getResendClient } from "@/lib/resend";
import { logAdminAuditEvent } from "@/utils/admin-audit";
import { closeAdminGate, sanitizeAdminNextPath } from "@/utils/admin-auth";
import {
  adminEmail, allowAttempt, credentialClient, field, passwordError, savePassword, usesSupabaseMail, validPassphrase, type AccountResult,
} from "@/utils/admin-credentials";
import {
  verifiedSetupUser, accountForEmail, activeFounder, adminSessionRef, founderContext, founderGrant, founderProfile,
} from "@/utils/admin-identity";
import { getNotificationFrom } from "@/utils/notification-email";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";

const denied = { error: "Check your admin email and password. If this is your first visit, set your password below." };
const wait = { error: "Please wait 15 minutes before trying again." };

export async function signInAdmin(form: FormData): Promise<AccountResult> {
  const email = adminEmail(form);
  const password = field(form, "password");
  if (!email || !validPassphrase(password)) return denied;
  if (!await allowAttempt("login", email, 8)) return wait;

  const check = credentialClient();
  const { data: { session, user }, error } = await check.auth.signInWithPassword({ email, password });
  if (error || !session || !user) return denied;

  let accepted = false;
  try {
    if (user.email?.toLowerCase() !== email || !activeFounder(user)) return denied;
    const profile = await founderProfile(user);
    if (!profile) return denied;
    const { data } = await check.auth.getClaims(session.access_token);
    if (data?.claims.sub !== user.id || !data.claims.session_id) return denied;
    const logged = await logAdminAuditEvent({
      action: "admin.sign_in",
      context: founderContext(user, profile.full_name),
      targetId: adminSessionRef(user, data.claims.session_id),
      targetTable: "admin_session",
      metadata: { email },
    });
    if (!logged) return { error: "Admin sign-in is temporarily unavailable." };

    const browser = await createClient();
    const result = await browser.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (result.error || result.data.user?.id !== user.id) return denied;
    accepted = true;
    return { redirectTo: sanitizeAdminNextPath(field(form, "next")) };
  } finally {
    if (!accepted) await check.auth.signOut({ scope: "local" });
  }
}

async function sendAdminCode(email: string) {
  const user = await accountForEmail(email);
  if (!user || !founderGrant(user)) return;
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error || data.user.id !== user.id || !data.properties.email_otp) {
    throw new Error("Code generation failed.");
  }
  const { error: deliveryError } = await getResendClient().emails.send({
    from: getNotificationFrom(),
    to: [email],
    subject: "Your PawJai Admin password code",
    text: [
      "Use this one-time code on the PawJai Admin password screen:",
      data.properties.email_otp,
      "Never share this code. If you didn’t request a password change, ignore this email.",
    ].join("\n\n"),
  });
  if (deliveryError) throw new Error("Code delivery failed.");
}

export async function requestAdminCode(form: FormData): Promise<AccountResult> {
  const email = adminEmail(form);
  if (!email) return { error: "Enter a valid admin email." };
  if (!await allowAttempt("send_code", email, 3)) return wait;

  // Deployments without Resend can use Supabase's own OTP or PKCE
  // email link. Only send to approved accounts and never create users here.
  if (usesSupabaseMail()) {
    const user = await accountForEmail(email);
    if (user && founderGrant(user)) {
      const supabase = await createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: "https://www.pawjaipet.com/auth/callback?next=%2Fadmin%2Flogin%3Fsetup%3D1",
        },
      });
      if (error) console.error("PawJai Admin email delivery failed.");
    }
    return { success: "If approved, open the link in this browser or enter the code from your email." };
  }

  // Keep the public response and timing independent of founder membership.
  after(async () => {
    try {
      await sendAdminCode(email);
    } catch {
      console.error("PawJai Admin code delivery failed.");
    }
  });
  return { success: "If this email has admin access, check your inbox and spam folder for a code." };
}

export async function resetAdminPassword(form: FormData): Promise<AccountResult> {
  const email = adminEmail(form);
  const token = field(form, "code").trim();
  const invalid = { error: "This code is invalid or expired. Request a new code and try again." };
  if (!email || (token ? !/^\d{6,10}$/.test(token) : !usesSupabaseMail())) return invalid;
  const validation = passwordError(form);
  if (validation) return { error: validation };
  if (!await allowAttempt("verify_code", email, 5)) return wait;

  if (!token) {
    const user = await verifiedSetupUser();
    if (user?.email?.toLowerCase() !== email) return invalid;
    const result = await savePassword(user, field(form, "password"));
    if (result.success) await closeAdminGate();
    return result;
  }

  const check = credentialClient();
  const { data, error } = await check.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.user || !data.session) return invalid;
  try {
    if (data.user.email?.toLowerCase() !== email || !founderGrant(data.user)) return invalid;
    return await savePassword(data.user, field(form, "password"));
  } finally {
    await check.auth.signOut({ scope: "local" });
  }
}
