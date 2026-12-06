import { notFound } from "next/navigation";

import { PageHeader } from "@/components/admin";
import { flightsEnabled } from "@/config/env";
import { flights } from "@/content/flights";
import { MyFlights } from "@/features/flights/components/my-flights";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: flights.mine.title, noIndex: true });

export default function MyFlightsPage() {
  if (!flightsEnabled) notFound();
  return (
    <div className="grid gap-6">
      <PageHeader lead="My" accent="flights." body={flights.mine.body} />
      <MyFlights />
    </div>
  );
}
