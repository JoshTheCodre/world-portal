import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/admin";
import { RoleGate } from "@/components/admin/role-gate";
import { flightsEnabled } from "@/config/env";
import { flightBookings as copy } from "@/content/admin";
import { AdminFlightsDesk } from "@/features/flights/components/admin-flights-desk";
import { AdminFlightsTable } from "@/features/flights/components/admin-flights-table";
import { buildMetadata } from "@/lib/seo";
import { getSession } from "@/server/auth";

export const metadata = buildMetadata({ title: "Flight bookings", noIndex: true });

export default async function AdminFlightsPage() {
  if (!flightsEnabled) notFound();
  const session = await getSession();
  if (!session) redirect("/admin/login");
  return (
    <div className="flex flex-col gap-8">
      <PageHeader lead={copy.lead} accent={copy.accent} body={copy.body} />
      <RoleGate href="/admin/flights">
        <AdminFlightsDesk role={session.role} />
        <Suspense>
          <AdminFlightsTable />
        </Suspense>
      </RoleGate>
    </div>
  );
}
