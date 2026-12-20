import { redirect } from "next/navigation";
import AdminReorgDraftPanel from "@/components/admin/AdminReorgDraftPanel";
import { requireGlobalAdmin } from "@/utils/admin-auth";
import { loadAdminDraftData } from "@/utils/admin-draft-data";

export const dynamic = "force-dynamic";

function buildAdminReturnTo(searchParams?: { bookingView?: string; newDogId?: string; newDogState?: string; role?: string; shelter?: string; view?: string; visitBucket?: string }) {
  const params = new URLSearchParams();

  if (searchParams?.shelter) params.set("shelter", searchParams.shelter);
  if (searchParams?.view && searchParams.view !== "about") params.set("view", searchParams.view);
  if (searchParams?.bookingView) params.set("bookingView", searchParams.bookingView);
  if (searchParams?.visitBucket) params.set("visitBucket", searchParams.visitBucket);
  if (searchParams?.role === "shelter") params.set("role", "shelter");
  if (searchParams?.newDogId) params.set("newDogId", searchParams.newDogId);
  if (searchParams?.newDogState) params.set("newDogState", searchParams.newDogState);

  const query = params.toString();
  return query ? `/admin?${query}` : "/admin";
}

export default async function AdminWorkspacePage({
  searchParams,
}: {
  searchParams?: Promise<{ bookingView?: string; message?: string; newDogId?: string; newDogState?: string; role?: string; shelter?: string; view?: string; visitBucket?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const admin = await requireGlobalAdmin(buildAdminReturnTo(resolvedSearchParams));

  if (resolvedSearchParams?.view === "about") {
    redirect("/admin/aboutcontent");
  }

  const data = await loadAdminDraftData();

  return (
    <AdminReorgDraftPanel
      adminEmail={admin.userEmail}
      data={data}
      initialBookingWorkspaceView={resolvedSearchParams?.bookingView}
      initialVisitBucket={resolvedSearchParams?.visitBucket}
      initialMainTab={resolvedSearchParams?.view}
      initialMessage={resolvedSearchParams?.message}
      initialMessageDogId={resolvedSearchParams?.newDogId}
      initialMessageDogState={resolvedSearchParams?.newDogState}
      initialRoleView={resolvedSearchParams?.role === "shelter" ? "shelter" : "pawjai"}
      initialShelterId={resolvedSearchParams?.shelter}
      initialShelterTab={resolvedSearchParams?.view}
    />
  );
}
