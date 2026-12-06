import { notFound } from "next/navigation";

import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { flightsEnabled } from "@/config/env";
import { flights } from "@/content/flights";
import { FlightCheckout } from "@/features/flights/components/flight-checkout";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: flights.checkout.title, noIndex: true });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FlightCheckoutPage({
  params,
  searchParams,
}: PageProps<"/flights/book/[offerId]">) {
  if (!flightsEnabled) notFound();
  const { offerId } = await params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(offerId)) notFound();
  // The search the offer came from; the API checks it belongs to the caller.
  const { search } = await searchParams;
  const searchId = typeof search === "string" && UUID.test(search) ? search : null;
  return (
    <Section spacing="md">
      <Container>
        <FlightCheckout offerId={offerId} searchId={searchId} />
      </Container>
    </Section>
  );
}
