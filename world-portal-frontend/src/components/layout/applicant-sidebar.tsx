"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ArrowUpRight, LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { applicantNav } from "@/config/applicant-navigation";
import { worldStreetSignIn } from "@/content/applicant";
import { useApplicantSession } from "@/features/applicant/hooks/use-applicant-session";
import { PlatformSidebar } from "@/ws/platform-sidebar";

// The shared WorldStreet sidebar (design-system PlatformSidebar), the same on every platform.
export function ApplicantSidebar() {
  const pathname = usePathname();
  const {
    isAuthenticated,
    monogram,
    displayName: name,
    signOut,
  } = useApplicantSession();

  return (
    <div className="hidden lg:block">
      <PlatformSidebar
        current="embassy"
        homeHref="/"
        linkAs={Link}
        className="[--ws-switch-accent:var(--primary)] [--ws-switch-ink:var(--primary-foreground)]"
        sections={[
          {
            label: "Applicant Console",
            items: applicantNav.map(({ title, href, icon: Icon, exact }) => {
              const active = exact ? pathname === href : pathname.startsWith(href);
              return {
                href,
                label: title,
                active,
                icon: <Icon className="size-[18px]" strokeWidth={active ? 2.2 : 1.9} />,
              };
            }),
          },
        ]}
        footer={
          <div className="flex flex-col gap-3">
            <Link
              href="/"
              className="group inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              View live site
              <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
            {isAuthenticated ? (
              <div className="flex flex-col gap-2 rounded-xl border border-border/60 bg-muted/50 p-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                    {monogram}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-foreground capitalize">
                      {name}
                    </p>
                    <p className="truncate text-[11px] font-medium text-muted-foreground">
                      Applicant
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  className="mt-1 text-[11.5px] text-muted-foreground hover:text-destructive"
                  onClick={() => void signOut()}
                  leftIcon={<LogOut className="size-3" />}
                >
                  {worldStreetSignIn.signOutLabel}
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-border/60 bg-muted/50 p-3 text-center">
                <p className="text-[12px] font-medium text-muted-foreground">
                  Guest User
                </p>
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}
