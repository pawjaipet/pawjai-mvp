"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { requestAdminCode, resetAdminPassword, signInAdmin } from "@/app/admin/login/actions";

const steps = {
  login: { title: "Sign in", submit: "Sign in", pending: "Signing in…", action: signInAdmin },
  request: { title: "Set or reset your password", submit: "Email me a code", pending: "Sending code…", action: requestAdminCode },
  reset: { title: "Choose a password", submit: "Save password", pending: "Saving password…", action: resetAdminPassword },
};
type Step = keyof typeof steps;

const fieldClass = "w-full rounded-2xl border border-[#c2ae99] bg-white px-4 py-3 text-base text-[#4f4338] focus:border-[#a8475a] focus:outline-none focus:ring-2 focus:ring-[#a8475a]/30";
const linkClass = "rounded-md py-2 text-sm font-semibold text-[#93394b] underline underline-offset-4 hover:text-[#702c39] disabled:opacity-60";

function PasswordField({ label, name, isNew = false }: {
  label: string;
  name: "password" | "confirmPassword";
  isNew?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const id = `admin-${name}`;
  const showHint = isNew && name === "password";
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          aria-describedby={showHint ? "password-hint" : undefined}
          autoCapitalize="none"
          autoComplete={isNew ? "new-password" : "current-password"}
          className={`${fieldClass} pr-14`}
          id={id}
          minLength={isNew ? 15 : undefined}
          name={name}
          required
          spellCheck={false}
          type={visible ? "text" : "password"}
        />
        <button
          aria-controls={id}
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-2xl hover:bg-[#f5f1e8]"
          onClick={() => setVisible(!visible)}
          type="button"
        >
          {visible ? <EyeOff aria-hidden size={20} /> : <Eye aria-hidden size={20} />}
        </button>
      </div>
      {showHint && (
        <p id="password-hint" className="mt-2 text-xs leading-5">
          Use a unique passphrase of at least 15 characters, up to 72 bytes. Spaces are welcome.
        </p>
      )}
    </div>
  );
}

export default function AdminPasswordLogin({ nextPath, changed, inboxSetup, verifiedEmail }: {
  nextPath: string;
  changed: boolean;
  inboxSetup: boolean;
  verifiedEmail?: string;
}) {
  const [step, setStep] = useState<Step>(verifiedEmail ? "reset" : "login");
  const [email, setEmail] = useState(verifiedEmail ?? "");
  const [viaLink, setViaLink] = useState(Boolean(verifiedEmail));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(changed ? "Password changed. Sign in with your new password." : "");
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);

  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  function goTo(next: Step, message = "") {
    setError("");
    setNotice(message);
    setViaLink(false);
    setStep(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setNotice("");
    setError("");
    setEmail(String(form.get("email") ?? "").trim());
    if (step === "reset") {
      const password = String(form.get("password") ?? "");
      if ([...password].length < 15 || new TextEncoder().encode(password).length > 72) {
        setError("Choose at least 15 characters within 72 bytes. Some characters take more than one byte.");
        return;
      }
      if (password !== form.get("confirmPassword")) {
        setError("The passwords don’t match. Check both fields and try again.");
        return;
      }
    }

    setPending(true);
    try {
      const result = await steps[step].action(form);
      if (result.error) {
        setError(result.error);
      } else if (step === "login" && result.redirectTo) {
        window.location.assign(result.redirectTo);
        return;
      } else if (step === "request" && result.success) {
        goTo("reset", result.success);
      } else if (step === "reset" && result.success) {
        goTo("login", result.success);
      } else {
        setError("We couldn’t complete that step. Please try again.");
      }
    } catch {
      setError("We couldn’t connect to PawJai. Please try again.");
    }
    setPending(false);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f5f1e8] px-4 py-8 text-[#65584f]">
      <section aria-labelledby="admin-heading" className="w-full max-w-md rounded-[32px] border border-[#e2d4c3] bg-white px-5 py-7 shadow-[0_20px_65px_rgba(101,88,79,0.1)] sm:p-9">
        <div className="flex items-center gap-3">
          <Image alt="" className="rounded-2xl bg-[#f5f1e8] p-1.5" height={56} src="/pawjai-logo-square.png" width={56} />
          <span className="text-sm font-bold uppercase tracking-[0.2em] text-[#93394b]">PawJai Admin</span>
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight outline-none" id="admin-heading" ref={heading} tabIndex={-1}>
          {steps[step].title}
        </h1>
        <p className="mt-2 text-sm leading-6">
          {step === "login" && "Use your individual admin email and password."}
          {step === "request" && (inboxSetup
            ? "Enter your admin email for a verification link or code. Open the link in this browser."
            : "Enter your admin email to get a one-time code for first-time setup or password recovery.")}
          {step === "reset" && (viaLink ? "Email verified. " : "Enter the code from your email. ")}
          {step === "reset" && "If you use this email on the public PawJai site, its password changes too."}
        </p>
        {notice && <p className="mt-4 rounded-xl bg-[#edf6e6] px-4 py-3 text-sm leading-5 text-[#365a2d]" role="status">{notice}</p>}

        <form aria-busy={pending} key={step} method="post" onSubmit={submit}>
          <fieldset className="mt-6 min-w-0 space-y-4" disabled={pending}>
            <div>
              <label className="mb-2 block text-sm font-semibold" htmlFor="admin-email">Admin email</label>
              <input
                autoCapitalize="none"
                autoComplete="username"
                className={`${fieldClass} read-only:bg-[#faf7f2]`}
                id="admin-email"
                name="email"
                onChange={event => setEmail(event.target.value)}
                readOnly={step === "reset"}
                required
                spellCheck={false}
                type="email"
                value={email}
              />
            </div>
            {step === "login" && (
              <>
                <input name="next" type="hidden" value={nextPath} />
                <PasswordField label="Password" name="password" />
              </>
            )}
            {step === "reset" && (
              <>
                {!viaLink && <div>
                  <label className="mb-2 block text-sm font-semibold" htmlFor="admin-code">Email code</label>
                  <input
                    autoComplete="one-time-code"
                    className={`${fieldClass} tracking-[0.2em]`}
                    id="admin-code"
                    inputMode="numeric"
                    maxLength={10}
                    name="code"
                    pattern="[0-9]{6,10}"
                    required
                    title="Enter the 6 to 10 digits from your email."
                    type="text"
                  />
                </div>}
                <PasswordField isNew label="New password" name="password" />
                <PasswordField isNew label="Confirm new password" name="confirmPassword" />
              </>
            )}
            {error && <p className="rounded-xl bg-[#fff1ef] px-4 py-3 text-sm leading-5 text-[#8d3428]" role="alert">{error}</p>}
            <button
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#a8475a] px-4 py-3 font-semibold text-white transition-colors hover:bg-[#8d3648] disabled:cursor-wait disabled:opacity-75"
              type="submit"
            >
              {pending && <LoaderCircle aria-hidden className="motion-safe:animate-spin" size={18} />}
              {pending ? steps[step].pending : step === "request" && inboxSetup ? "Send verification email" : steps[step].submit}
            </button>
          </fieldset>
        </form>

        <div className="mt-3 flex flex-wrap justify-between gap-x-3">
          {step === "login" ? (
            <button type="button" disabled={pending} className={linkClass} onClick={() => goTo("request")}>
              First time or forgot your password?
            </button>
          ) : (
            <>
              <button type="button" disabled={pending} className={linkClass} onClick={() => goTo("login")}>Back to sign in</button>
              {step === "reset" && (
                <button type="button" disabled={pending} className={linkClass} onClick={() => goTo("request")}>Request another code</button>
              )}
            </>
          )}
        </div>
        <p className="mt-4 border-t border-[#eadfce] pt-5 text-sm">
          Partner shelter? <Link className={linkClass} href="/shelter">Open the Shelter Portal</Link>
        </p>
      </section>
    </div>
  );
}
