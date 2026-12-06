import { notFound } from "next/navigation";

import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { flightsEnabled } from "@/config/env";
import { flights } from "@/content/flights";
import { FlightBookingDetail } from "@/features/flights/components/flight-booking-detail";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: flights.booking.title, noIndex: true });

export default async function FlightBookingPage({
  params,
}: PageProps<"/flights/bookings/[reference]">) {
  if (!flightsEnabled) notFound();
  const { reference } = await params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(reference)) notFound();
  return (
    <Section spacing="md">
      <Container size="content" className="max-w-3xl">
        <FlightBookingDetail reference={reference} />
      </Container>
    </Section>
  );
}
