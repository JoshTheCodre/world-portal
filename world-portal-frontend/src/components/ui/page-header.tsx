import Link from "next/link";

import { ArrowLeft, type LucideIcon } from "lucide-react";

import { SectionHeading } from "@/components/ui/section-heading";
import { cn } from "@/lib/utils";

export type PageHeaderProps = {
  /** This page's name in the breadcrumb, e.g. "Hire a pro". */
  crumb: string;
  /** Sans-serif first half of the title. */
  lead: React.ReactNode;
  /** Serif-italic second half of the title. */
  accent?: React.ReactNode;
  /** One line under the title. Keep it to one sentence or two. */
  body?: React.ReactNode;
  /** A short promise or status, shown as a small chip. */
  note?: React.ReactNode;
  noteIcon?: LucideIcon;
  className?: string;
  children?: React.ReactNode;
};

/**
 * The top of every inner page: a breadcrumb back to the home page, a compact
 * two-tone title, one line of intro and an optional chip. It replaces the old
 * back link + eyebrow pill + 42px title + paragraph, which pushed each page's
 * real content below the fold.
 */
export function PageHeader({
  crumb,
  lead,
  accent,
  body,
  note,
  noteIcon: NoteIcon,
  className,
  children,
}: PageHeaderProps) {
  return (
    <div data-slot="page-header" className={cn("grid justify-items-start", className)}>
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
          <li>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              E-Embassy
            </Link>
          </li>
          <li aria-hidden className="text-muted-foreground/50">
            /
          </li>
          <li aria-current="page" className="text-foreground">
            {crumb}
          </li>
        </ol>
      </nav>

      <SectionHeading as="h1" size="xs" lead={lead} accent={accent} className="mt-3" />

      {body ? (
        <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-pretty text-muted-foreground">
          {body}
        </p>
      ) : null}

      {note ? (
        <p className="mt-3 inline-flex items-start gap-1.5 rounded-xl bg-primary/10 px-3 py-1.5 text-[12px] leading-snug font-medium text-primary dark:bg-primary/15 dark:text-brand-300">
          {NoteIcon ? (
            <NoteIcon className="mt-px size-3.5 shrink-0" aria-hidden />
          ) : null}
          {note}
        </p>
      ) : null}

      {children}
    </div>
  );
}
