import { Badge, type BadgeProps } from "@/components/ui/badge";
import { flights as copy } from "@/content/flights";
import type { FlightBookingStatus } from "@/features/flights/types";

const tone: Record<FlightBookingStatus, NonNullable<BadgeProps["variant"]>> = {
  PENDING_PAYMENT: "softNeutral",
  PAID: "softWarning",
  TICKETING: "softWarning",
  CONFIRMED: "softSuccess",
  FAILED: "softDestructive",
  CANCELLED: "softNeutral",
};

/** A flight booking's status: a tone plus a word, never colour alone. */
export function FlightStatusBadge({ status }: { status: FlightBookingStatus }) {
  return (
    <Badge variant={tone[status]} size="sm" dot>
      {copy.status[status]}
    </Badge>
  );
}
