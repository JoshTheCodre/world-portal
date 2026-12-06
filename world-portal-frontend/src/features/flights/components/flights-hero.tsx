import Image from "next/image";

import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { flights as copy } from "@/content/flights";
import { cn } from "@/lib/utils";

/**
 * The top of /flights: a photograph above the clouds with a blue wash, a
 * one-line title in white, and the search card straight under it, floating
 * over the band's lower edge.
 * With a search on screen the band shrinks to a strip behind the summary and
 * the title is kept for screen readers only, so results start high up.
 */
export function FlightsHero({
  compact = false,
  children,
}: {
  compact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="relative isolate">
      <div
        aria-hidden
        className={cn(
          "absolute inset-x-0 top-0 -z-10 overflow-hidden",
          compact ? "h-44" : "h-[300px] sm:h-[320px] lg:h-[340px]",
        )}
      >
        <Image
          src="/images/travel/flight-cloud.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[50%_62%]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-950/80 via-brand-900/55 to-brand-800/25" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-background to-transparent" />
      </div>
      <Container
        className={cn("grid", compact ? "gap-5 pt-8" : "gap-5 pt-7 sm:gap-6 sm:pt-10")}
      >
        {/* One line, so the search sits high: the promises say the rest. */}
        <SectionHeading
          as="h1"
          onDark
          align="center"
          lead={copy.hero.lead}
          accent={copy.hero.accent}
          size="sm"
          className={cn("text-shadow-lg", compact && "sr-only")}
        />
        {children}
      </Container>
    </div>
  );
}

/** Holds the card's place while the search reads the address bar. */
export function SearchCardSkeleton() {
  return <Skeleton className="h-[188px] rounded-3xl shadow-xl lg:h-[148px]" />;
}
