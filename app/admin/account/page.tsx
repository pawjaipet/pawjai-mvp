import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import AdminAccountForms from "@/components/admin/AdminAccountForms";
import { requireGlobalAdmin } from "@/utils/admin-auth";
import { founderDirectory, ownerEmail } from "@/utils/admin-identity";

export default async function AdminAccountPage() {
  const context = await requireGlobalAdmin("/admin/account");
  const email = context.userEmail!;
  const founders = email.toLowerCase() === ownerEmail() ? await founderDirectory() : null;

  return (
    <div className="min-h-dvh bg-[#f5f1e8] px-4 py-8 text-[#65584f]">
      <div className={founders ? "mx-auto max-w-5xl" : "mx-auto max-w-xl"}>
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
          <Link className="inline-flex items-center gap-2 hover:underline" href="/admin">
            <ArrowLeft size={16} aria-hidden /> PawJai Admin
          </Link>
          <Link className="inline-flex items-center gap-2 hover:underline" href="/admin/audit">
            <ShieldCheck size={17} aria-hidden /> Audit log
          </Link>
        </div>
        <h1 className="mb-6 text-3xl font-semibold">My account</h1>
        <AdminAccountForms email={email} founders={founders} />
      </div>
    </div>
  );
}
