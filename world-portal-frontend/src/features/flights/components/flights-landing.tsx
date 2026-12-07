import { ArrowRight, Luggage, Plane, ShieldCheck, Wallet } from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SectionHeading } from "@/components/ui/section-heading";
import { flights as copy } from "@/content/flights";
import { tripKind } from "@/features/flights/trip-kind";

const text = copy.landing;

export type PopularRoute = (typeof text.routes)[number];

/** Three plain promises, each one true of every booking. */
export function TrustPoints() {
  const points = [
    { icon: Wallet, ...text.trust.wallet },
    { icon: ShieldCheck, ...text.trust.refund },
    { icon: Luggage, ...text.trust.rules },
  ];
  return (
    <section aria-label={text.trustLabel}>
      <ul className="grid gap-3 sm:grid-cols-3">
        {points.map(({ icon: Icon, title, body }) => (
          <li
            key={title}
            className="flex items-start gap-3.5 rounded-2xl border border-border/70 bg-card p-5"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="grid gap-1">
              <span className="text-[14.5px] font-semibold">{title}</span>
              <span className="text-[13px] leading-relaxed text-muted-foreground">
                {body}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Routes people fly most from here. A tap fills From and To and moves on to
 * the dates; no price is shown, because none is known until a search runs.
 */
/** Routes inside the country first, then those that leave it. */
const ROUTE_GROUPS = ["local", "international"] as const;

export function PopularRoutes({ onPick }: { onPick: (route: PopularRoute) => void }) {
  return (
    <section
      aria-label={`${text.routesLead} ${text.routesAccent}`}
      className="grid gap-6"
    >
      <SectionHeading
        lead={text.routesLead}
        accent={text.routesAccent}
        body={text.routesBody}
        size="xs"
      />
      <div className="grid gap-6">
        {ROUTE_GROUPS.map((kind) => {
          const routes = text.routes.filter(
            (route) => tripKind(route.from, route.to)?.kind === kind,
          );
          return routes.length ? (
            <div key={kind} className="grid gap-3">
              <h3
                id={`popular-routes-${kind}`}
                className="text-[13px] font-semibold text-muted-foreground"
              >
                {text.routeGroups[kind]}
              </h3>
              <ul
                aria-labelledby={`popular-routes-${kind}`}
                className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
              >
                {routes.map((route) => (
                  <li key={`${route.from}-${route.to}`}>
                    <button
                      type="button"
                      onClick={() => onPick(route)}
                      aria-label={text.route(route.fromCity, route.toCity)}
                      className="group grid w-full gap-2 rounded-2xl border border-border/70 bg-card p-3.5 text-left transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:hover:translate-y-0 sm:gap-2.5 sm:p-4"
                    >
                      {/* Codes on a flight path: short enough for two columns on a phone. */}
                      <span
                        aria-hidden
                        className="flex items-center gap-2 font-mono text-[12px] font-semibold text-muted-foreground"
                      >
                        {route.from}
                        <span className="relative h-px flex-1 border-t border-dashed border-border">
                          <Plane className="absolute top-1/2 left-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 bg-card text-primary" />
                        </span>
                        {route.to}
                      </span>
                      <span className="grid min-w-0">
                        <span className="truncate text-[14px] font-semibold sm:text-[15px]">
                          {route.fromCity}
                        </span>
                        <span className="truncate text-[13px] text-muted-foreground">
                          to {route.toCity}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className="hidden items-center gap-1 text-[12.5px] font-medium text-primary sm:flex"
                      >
                        {copy.form.search}
                        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null;
        })}
      </div>
    </section>
  );
}

/** What people ask before they book, answered from how booking works here. */
export function FlightsFaq() {
  return (
    <section
      aria-label={`${text.faqLead} ${text.faqAccent}`}
      className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-12"
    >
      <SectionHeading lead={text.faqLead} accent={text.faqAccent} size="sm" />
      <Accordion
        type="single"
        collapsible
        className="rounded-2xl border border-border/70 bg-card px-5"
      >
        {text.faq.map((item, i) => (
          <AccordionItem key={item.q} value={`faq-${i}`}>
            <AccordionTrigger className="text-[15px]">{item.q}</AccordionTrigger>
            <AccordionContent>{item.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
