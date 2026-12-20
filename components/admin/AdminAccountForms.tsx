"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut, UserRound, Users } from "lucide-react";
import { addFounder, changeAdminPassword, removeFounder, signOutAdmin } from "@/app/admin/account/actions";

type Founder = { id: string; email: string; active: boolean };
type Result = { error?: string; success?: string; redirectTo?: string };

const card = "min-w-0 rounded-[28px] border border-[#d6c8ad] bg-white p-5 text-[#65584f] shadow-[0_10px_28px_rgba(101,88,79,0.06)] sm:p-7";
const input = "mt-1.5 block w-full rounded-2xl border border-[#c4b59e] bg-white px-4 py-3 text-base font-normal outline-none focus:border-[#a8475a] focus:ring-2 focus:ring-[#a8475a]/25";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60";
const primary = button + " bg-[#65584f] text-white hover:bg-[#51463f]";

export function AdminAccountControls({ email }: { email?: string | null }) {
  return (
    <div className="flex max-w-full flex-wrap items-center gap-2 lg:justify-end">
      {email && (
        <p className="w-full break-all text-sm lg:text-right">
          Signed in as <strong data-i18n-ignore>{email}</strong>
        </p>
      )}
      <Link className={button + " border border-[#d6c8ad] bg-white hover:bg-[#f5f1e8]"} href="/admin/account">
        <UserRound aria-hidden size={16} /> My account
      </Link>
      <form action={signOutAdmin}>
        <button className={primary} type="submit"><LogOut aria-hidden size={16} /> Sign out</button>
      </form>
    </div>
  );
}

function CurrentPassword({ email }: { email: string }) {
  return (
    <label className="block text-sm font-semibold">
      Your current password
      <input type="hidden" name="username" autoComplete="username" value={email} />
      <input required type="password" name="currentPassword" autoComplete="current-password" className={input} />
    </label>
  );
}

function Feedback({ result }: { result: Result }) {
  if (result.error) return <p role="alert" className="rounded-2xl bg-[#fff1ef] p-3 text-sm text-[#962e26]">{result.error}</p>;
  if (result.success) return <p role="status" className="rounded-2xl bg-[#eaf6df] p-3 text-sm text-[#355c20]">{result.success}</p>;
  return null;
}

function useAccountAction(action: (form: FormData) => Promise<Result>) {
  return useActionState(async (_previous: Result, form: FormData): Promise<Result> => {
    try {
      const result = await action(form);
      if (result.redirectTo && !result.error) window.location.assign(result.redirectTo);
      return result;
    } catch {
      return { error: "We couldn't confirm the change. Refresh this page and check your account." };
    }
  }, {});
}

async function updatePassword(form: FormData): Promise<Result> {
  const password = String(form.get("password") ?? "");
  if (Array.from(password).length < 15 || new TextEncoder().encode(password).length > 72) {
    return { error: "Use at least 15 characters and no more than 72 UTF-8 bytes." };
  }
  if (password !== form.get("confirmPassword")) return { error: "The new passwords don’t match." };
  return changeAdminPassword(form);
}

function FounderAccess({ email, founders }: { email: string; founders: Founder[] }) {
  const router = useRouter();
  const [removing, setRemoving] = useState<string | null>(null);
  const [added, add, adding] = useAccountAction(async (form) => {
    const result = await addFounder(form);
    if (!result.error) router.refresh();
    return result;
  });
  const [removed, remove, revoking] = useAccountAction(async (form) => {
    const result = await removeFounder(form);
    if (!result.error) {
      setRemoving(null);
      router.refresh();
    }
    return result;
  });

  return (
    <section className={card}>
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <Users aria-hidden size={21} /> Founder access
      </h2>
      {founders.length === 0 && <p className="mt-3 text-sm">You’re the only founder with access.</p>}
      <ul className="mt-3 divide-y divide-[#e9e1d4]">
        {founders.map((founder) => {
          const self = founder.email.toLowerCase() === email.toLowerCase();
          return (
            <li key={founder.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-all text-sm font-semibold" data-i18n-ignore>{founder.email}</p>
                  <p className={founder.active ? "text-xs text-[#3f6f24]" : "text-xs text-[#8a5a1f]"}>
                    {self ? "You · Owner" : founder.active ? "Active" : "Awaiting setup"}
                  </p>
                </div>
                {!self && removing !== founder.id && (
                  <button
                    type="button"
                    className="min-h-11 text-sm font-semibold text-[#962e26] hover:underline"
                    onClick={() => setRemoving(founder.id)}
                    disabled={adding || revoking}
                    aria-label={`Remove access for ${founder.email}`}
                  >
                    Remove access
                  </button>
                )}
              </div>
              {removing === founder.id && !self && (
                <form action={remove} className="mt-3 space-y-3 rounded-2xl bg-[#fff4f2] p-4">
                  <input type="hidden" name="id" value={founder.id} />
                  <p className="break-words text-sm leading-6">
                    Remove HQ access for <strong className="break-all" data-i18n-ignore>{founder.email}</strong>?
                    Their public PawJai account will stay intact.
                  </p>
                  <CurrentPassword email={email} />
                  <div className="flex flex-wrap gap-1">
                    <button type="submit" disabled={revoking} className={button + " bg-[#962e26] text-white"}>
                      {revoking ? "Removing…" : "Confirm removal"}
                    </button>
                    <button type="button" disabled={revoking} className={button} onClick={() => setRemoving(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <Feedback result={removed} />
      <form action={add} className="mt-3 space-y-4 border-t border-[#e9e1d4] pt-5">
        <h3 className="font-semibold">Add a founder</h3>
        <p className="text-sm leading-6">
          Approve this email address for full PawJai HQ access. Adding it sends no email.
          Ask the founder to request a code at <strong className="break-all">www.pawjaipet.com/admin/login</strong> and set their own password.
        </p>
        <label className="block text-sm font-semibold">
          Founder’s email
          <input type="email" required name="email" autoComplete="off" autoCapitalize="none" spellCheck={false} className={input} />
        </label>
        <CurrentPassword email={email} />
        <Feedback result={added} />
        <button type="submit" disabled={adding || revoking} className={primary}>
          {adding ? "Approving…" : "Approve founder"}
        </button>
      </form>
    </section>
  );
}

export default function AdminAccountForms({ email, founders }: { email: string; founders: Founder[] | null }) {
  const [result, change, pending] = useAccountAction(updatePassword);

  return (
    <div className={founders ? "grid items-start gap-5 lg:grid-cols-2" : "mx-auto max-w-xl"}>
      <section className={card}>
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <KeyRound aria-hidden size={21} /> Change password
        </h2>
        <p className="mt-3 break-all text-sm font-semibold" data-i18n-ignore>{email}</p>
        <p className="mt-2 text-sm leading-6">
          If you use this email on the public PawJai site, your password there will change too.
        </p>
        <form action={change} className="mt-5 space-y-4">
          <CurrentPassword email={email} />
          <label className="block text-sm font-semibold">
            New password
            <input type="password" required name="password" autoComplete="new-password" minLength={15} aria-describedby="admin-password-hint" className={input} />
          </label>
          <p id="admin-password-hint" className="text-sm leading-5">
            Choose a unique passphrase of at least 15 characters. The limit is 72 UTF-8 bytes.
          </p>
          <label className="block text-sm font-semibold">
            Confirm new password
            <input type="password" required name="confirmPassword" autoComplete="new-password" minLength={15} className={input} />
          </label>
          <Feedback result={result} />
          <button type="submit" disabled={pending} className={primary}>{pending ? "Saving…" : "Change password"}</button>
        </form>
      </section>
      {founders !== null && <FounderAccess email={email} founders={founders} />}
    </div>
  );
}
