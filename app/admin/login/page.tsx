import { redirect } from "next/navigation";
import AdminPasswordLogin from "@/components/admin/AdminPasswordLogin";
import { getAdminAuthContext, sanitizeAdminNextPath } from "@/utils/admin-auth";
import { usesSupabaseMail } from "@/utils/admin-credentials";
import { verifiedSetupUser } from "@/utils/admin-identity";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string | string[]; changed?: string; setup?: string }>;
}) {
  const params = await searchParams;
  const next = params?.next;
  const nextPath = sanitizeAdminNextPath(typeof next === "string" ? next : null);
  const context = await getAdminAuthContext();

  if (context?.isGlobalAdmin) redirect(nextPath);

  const inboxSetup = usesSupabaseMail();
  const verified = inboxSetup && params?.setup === "1" ? await verifiedSetupUser() : null;
  return (
    <AdminPasswordLogin
      nextPath={nextPath}
      changed={params?.changed === "1"}
      inboxSetup={inboxSetup}
      verifiedEmail={verified?.email}
    />
  );
}
