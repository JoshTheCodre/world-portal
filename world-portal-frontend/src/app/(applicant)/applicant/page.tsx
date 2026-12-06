"use client";

import * as React from "react";
import Link from "next/link";

import {
  BookUser,
  Building2,
  Calendar,
  FileCheck2,
  Globe,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";

import { PageHeader } from "@/components/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { worldStreetSignIn } from "@/content/applicant";
import { WorldStreetSignInDialog } from "@/features/applicant/components/worldstreet-sign-in-dialog";
import { useApplicantSession } from "@/features/applicant/hooks/use-applicant-session";
import { BarList } from "@/features/dashboard/components/bar-list";
import { ShareBar } from "@/features/dashboard/components/share-bar";
import { StatCard } from "@/features/dashboard/components/stat-card";
import { useDebounce } from "@/hooks/use-debounce";
import { useMounted } from "@/hooks/use-mounted";
import { formatCurrency, formatDate, formatRelative } from "@/lib/utils";

type HiredBookingRecord = {
  id: string;
  reference: string;
  travellerName: string;
  travellerEmail: string;
  travellerPhone?: string;
  destinationCity: string;
  startsAt: string;
  endsAt: string;
  status: "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  totalAmount: string | number;
  currency?: string;
  notes?: string;
  createdAt: string;
  professional?: {
    id: string;
    name: string;
    title: string;
    category: string;
    bio?: string;
    city?: string;
    country?: string;
    hourlyRate?: string | number;
    rating?: string | number;
    completedJobs?: number;
    isVerified?: boolean;
  };
  visaDocumentation?: {
    applicationNo: string;
    status: string;
    targetCountry: string;
  };
  assignedStaff?: Array<{
    id: string;
    name: string;
    role: string;
    category?: string;
    photoUrl?: string;
    phone?: string;
    experienceYears?: number;
  }>;
  agency?: {
    id: string;
    name: string;
    email: string;
    phone: string;
    website?: string | null;
    logoUrl?: string | null;
    country?: string;
    cities?: string[];
  };
};

function getMonogram(name: string): string {
  if (!name) return "PRO";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function ApplicantOverviewPage() {
  const mounted = useMounted();

  const { isAuthenticated, displayName } = useApplicantSession();

  const [loginModalOpen, setLoginModalOpen] = React.useState(false);
  const [bookings, setBookings] = React.useState<HiredBookingRecord[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [selectedBooking, setSelectedBooking] =
    React.useState<HiredBookingRecord | null>(null);

  // Search and Filter controls
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const debouncedSearch = useDebounce(search, 250);

  // Auto-fetch applicant data when authenticated
  const canFetch = mounted && isAuthenticated;

  // The skeleton goes up the moment a fetch is due. Set while rendering (React's
  // "adjust state when a prop changes"), never synchronously in the effect.
  const [fetchDue, setFetchDue] = React.useState(false);
  if (canFetch !== fetchDue) {
    setFetchDue(canFetch);
    if (canFetch) setLoading(true);
  }

  React.useEffect(() => {
    if (!canFetch) return;

    // Whose records these are comes from the WorldStreet session.
    fetch("/api/me/hires")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setBookings(data);
        } else {
          setBookings([]);
        }
      })
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  }, [canFetch]);

  // Compute stats for Admin-style StatCards
  const stats = React.useMemo(() => {
    const totalHires = bookings.length;
    const confirmedHires = bookings.filter(
      (b) => b.status === "CONFIRMED" || b.status === "COMPLETED",
    ).length;
    const pendingHires = bookings.filter((b) => b.status === "REQUESTED").length;
    const totalPaid = bookings.reduce(
      (sum, b) => sum + (parseFloat(String(b.totalAmount)) || 0),
      0,
    );

    return {
      visas: { active: 1, total: 1, approved: 0 },
      passports: { active: 0, total: 0 },
      hires: { active: confirmedHires, total: totalHires, pending: pendingHires },
      revenue: { collected: totalPaid },
    };
  }, [bookings]);

  // Pipeline distribution items for BarList
  const pipelineItems = React.useMemo(() => {
    const requested = bookings.filter((b) => b.status === "REQUESTED").length;
    const confirmed = bookings.filter((b) => b.status === "CONFIRMED").length;
    const completed = bookings.filter((b) => b.status === "COMPLETED").length;

    return [
      { label: "Submitted", value: requested > 0 ? requested : 1 },
      { label: "Evaluated", value: 1 },
      { label: "Under review", value: confirmed },
      { label: "Approved", value: completed },
    ];
  }, [bookings]);

  // Category breakdown for ShareBar
  const categorySegments = React.useMemo(() => {
    const drivers = bookings.filter(
      (b) => b.professional?.category === "driver",
    ).length;
    const security = bookings.filter(
      (b) => b.professional?.category === "security",
    ).length;
    const guides = bookings.filter(
      (b) => b.professional?.category === "tour_guide",
    ).length;
    const interpreters = bookings.filter(
      (b) => b.professional?.category === "interpreter",
    ).length;

    const segments = [];
    if (drivers > 0) segments.push({ label: "Private Driver", value: drivers });
    if (security > 0) segments.push({ label: "Personal Security", value: security });
    if (guides > 0) segments.push({ label: "Tour Guide", value: guides });
    if (interpreters > 0) segments.push({ label: "Interpreter", value: interpreters });
    if (segments.length === 0)
      segments.push({ label: "Destination Services", value: 1 });

    return segments;
  }, [bookings]);

  const filteredBookings = React.useMemo(() => {
    return bookings.filter((b) => {
      const matchSearch =
        !debouncedSearch ||
        b.reference.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        b.destinationCity.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        b.professional?.name.toLowerCase().includes(debouncedSearch.toLowerCase());

      const matchStatus = statusFilter === "ALL" || b.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [bookings, debouncedSearch, statusFilter]);

  if (!mounted) {
    return (
      <div className="space-y-6">
        <Skeleton shape="text" className="h-8 w-48" />
        <Skeleton shape="block" className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  const applicantName = displayName;

  return (
    <div className="flex flex-col gap-8">
      {/* Admin-Style PageHeader */}
      <PageHeader
        lead="Applicant Overview &"
        accent={isAuthenticated ? applicantName : "Console"}
        body="Monitor your active visa and passport applications, inspect destination hires, view pipeline status, and track trip spending."
      />

      {!isAuthenticated ? (
        <Card
          variant="solid"
          radius="lg"
          padding="none"
          className="space-y-4 border border-border p-12 text-center"
        >
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="size-7" />
          </div>
          <h2 className="text-[22px] font-semibold text-ink-900">
            Sign in to view your applicant console
          </h2>
          <p className="mx-auto max-w-md text-[14px] leading-relaxed text-muted-foreground">
            Access your active pro bookings, view travel timelines, check confirmation
            status, and manage destination services.
          </p>
          <div className="flex justify-center pt-2">
            <Button
              variant="primary"
              size="md"
              onClick={() => setLoginModalOpen(true)}
              leftIcon={<Mail className="size-4" />}
            >
              {worldStreetSignIn.title}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Top 4 StatCards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={FileCheck2}
              label="Visa Applications"
              value={String(stats.visas.active)}
              hint={`${stats.visas.total} in total · ${stats.visas.approved} approved`}
            />
            <StatCard
              icon={BookUser}
              label="Passport Applications"
              value={String(stats.passports.active)}
              hint={`${stats.passports.total} in total`}
            />
            <StatCard
              icon={Users}
              label="Hired Professionals"
              value={String(stats.hires.active)}
              hint={`${stats.hires.total} total hires · ${stats.hires.pending} pending`}
            />
            <StatCard
              icon={TrendingUp}
              label="Financial Summary"
              value={formatCurrency(stats.revenue.collected)}
              hint="Paid for travel & pro bookings"
            />
          </div>

          {/* Pipeline & Category Breakdown Section */}
          <div className="grid items-stretch gap-4 lg:grid-cols-3">
            <Card
              variant="solid"
              radius="lg"
              padding="none"
              className="flex flex-col justify-between p-5 lg:col-span-2"
            >
              <div>
                <CardTitle className="text-base font-semibold text-ink-900">
                  Application & Journey Pipeline
                </CardTitle>
                <CardDescription className="mt-1 text-[13px]">
                  Live status progression across document evaluation, officer review,
                  and physical verification.
                </CardDescription>
                <BarList className="mt-5" items={pipelineItems} />
              </div>
            </Card>

            <Card
              variant="solid"
              radius="lg"
              padding="none"
              className="flex flex-col justify-between p-5"
            >
              <div>
                <CardTitle className="text-base font-semibold text-ink-900">
                  Destination Hires Share
                </CardTitle>
                <CardDescription className="mt-1 text-[13px]">
                  Distribution of booked destination specialists.
                </CardDescription>
                <ShareBar className="mt-5" segments={categorySegments} />
              </div>
              <Button asChild variant="outline" size="sm" className="mt-6">
                <Link href="/hire">
                  <Plus className="mr-1 size-3.5" /> Hire Destination Specialist
                </Link>
              </Button>
            </Card>
          </div>

          {/* Recent Submissions & Hires Table */}
          <Card variant="solid" radius="lg" padding="none" className="gap-0 p-5">
            <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="text-base font-semibold text-ink-900">
                  Master Applications & Hires Ledger
                </CardTitle>
                <CardDescription className="mt-0.5 text-[13px]">
                  Complete listing of your active visa applications, passport files, and
                  hired professionals.
                </CardDescription>
              </div>

              <div className="flex items-center gap-3">
                <Input
                  placeholder="Filter by ref, name, or city..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  leftIcon={<Search className="size-4 text-muted-foreground" />}
                  className="w-48 sm:w-60"
                />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="REQUESTED">Requested</SelectItem>
                    <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                    <SelectItem value="COMPLETED">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {loading ? (
              <div className="space-y-3 py-4">
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            ) : filteredBookings.length === 0 ? (
              <EmptyState
                icon={FileCheck2}
                title="No active hire bookings found"
                description="Your submitted visa files and hired pro bookings will appear in this ledger."
                className="mt-6"
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href="/hire">Browse Professionals Directory</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="mt-3 divide-y divide-border/60">
                {filteredBookings.map((booking) => {
                  const proName = booking.professional?.name || "Private Specialist";
                  const proTitle =
                    booking.professional?.title ||
                    booking.professional?.category ||
                    "Hire Booking";
                  const amount = parseFloat(String(booking.totalAmount)) || 0;

                  return (
                    <li key={booking.id}>
                      <div
                        onClick={() => setSelectedBooking(booking)}
                        className="-mx-2 flex cursor-pointer items-center justify-between gap-4 rounded-xl px-3 py-3.5 transition-colors hover:bg-muted/40"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/20 bg-primary/10 text-xs font-bold text-primary">
                            {getMonogram(proName)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14px] font-semibold text-foreground">
                              {proName}
                            </p>
                            <p className="truncate text-[12.5px] text-muted-foreground">
                              Ref #{booking.reference} · {proTitle} ·{" "}
                              {booking.destinationCity}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <Badge
                            variant={
                              booking.status === "CONFIRMED"
                                ? "softSuccess"
                                : booking.status === "REQUESTED"
                                  ? "softWarning"
                                  : booking.status === "CANCELLED"
                                    ? "destructive"
                                    : "outline"
                            }
                            size="sm"
                          >
                            {booking.status}
                          </Badge>
                          <span className="font-mono text-[14px] font-semibold text-foreground">
                            {formatCurrency(amount, booking.currency)}
                          </span>
                          <span className="hidden w-24 shrink-0 text-right text-[12px] text-muted-foreground sm:block">
                            {formatRelative(booking.createdAt)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Booking Inspection Dialog */}
      <Dialog
        open={!!selectedBooking}
        onOpenChange={(open) => !open && setSelectedBooking(null)}
      >
        {selectedBooking && (
          <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
            <DialogHeader className="border-b border-border pb-4">
              <div className="flex items-start gap-4">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-lg font-bold text-primary">
                  {getMonogram(selectedBooking.professional?.name || "PRO")}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <DialogTitle className="text-xl leading-tight font-bold text-ink-900">
                      {selectedBooking.professional?.name || "Private Specialist"}
                    </DialogTitle>
                    <Badge
                      variant={
                        selectedBooking.status === "CONFIRMED"
                          ? "softSuccess"
                          : selectedBooking.status === "REQUESTED"
                            ? "softWarning"
                            : selectedBooking.status === "CANCELLED"
                              ? "destructive"
                              : "outline"
                      }
                      size="sm"
                      className="shrink-0 text-[11px] tracking-wider uppercase"
                    >
                      {selectedBooking.status}
                    </Badge>
                  </div>
                  <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
                    {selectedBooking.professional?.title || "Destination Professional"}{" "}
                    · {selectedBooking.destinationCity}
                  </DialogDescription>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant="muted" size="sm" className="font-mono text-[11px]">
                      Ref #{selectedBooking.reference}
                    </Badge>
                    {selectedBooking.professional?.category && (
                      <Badge variant="muted" size="sm" className="capitalize">
                        {selectedBooking.professional.category}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-6 py-2">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-3">
                <div>
                  <span className="block text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Total Amount
                  </span>
                  <p className="mt-1 text-lg font-bold text-ink-900">
                    {formatCurrency(
                      parseFloat(String(selectedBooking.totalAmount)),
                      selectedBooking.currency,
                    )}
                  </p>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Destination City
                  </span>
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium text-foreground">
                    <MapPin className="size-3.5 shrink-0 text-primary" />
                    {selectedBooking.destinationCity}
                  </p>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Schedule Dates
                  </span>
                  <p className="mt-1 flex items-center gap-1 text-xs font-medium text-foreground">
                    <Calendar className="size-3.5 shrink-0 text-primary" />
                    {formatDate(selectedBooking.startsAt)} –{" "}
                    {formatDate(selectedBooking.endsAt)}
                  </p>
                </div>
              </div>

              {/* Staff & Agency Contact Details (Released upon Confirmation) */}
              {selectedBooking.status === "CONFIRMED" ||
              selectedBooking.status === "COMPLETED" ? (
                <div className="space-y-4">
                  {/* Assigned Staff Contacts */}
                  {selectedBooking.assignedStaff &&
                  selectedBooking.assignedStaff.length > 0 ? (
                    <div className="space-y-2">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                        <UserCheck className="size-3.5 text-primary" />
                        Assigned Specialist & Direct Contact
                      </h4>
                      <div className="space-y-2">
                        {selectedBooking.assignedStaff.map((staff) => (
                          <div
                            key={staff.id}
                            className="flex flex-col justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3.5 sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-sm font-bold text-primary">
                                {getMonogram(staff.name)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-foreground">
                                  {staff.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {staff.role}{" "}
                                  {staff.experienceYears
                                    ? `· ${staff.experienceYears}y exp`
                                    : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pl-13 sm:pl-0">
                              {staff.phone ? (
                                <Button
                                  asChild
                                  variant="primary"
                                  size="sm"
                                  className="h-8 gap-1.5 text-xs"
                                >
                                  <a href={`tel:${staff.phone}`}>
                                    <Phone className="size-3.5" />
                                    {staff.phone}
                                  </a>
                                </Button>
                              ) : (
                                <Badge variant="softNeutral" size="sm">
                                  Contact Via Agency
                                </Badge>
                              )}
                              <Badge variant="softSuccess" size="sm">
                                Assigned
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Agency Direct Contact */}
                  {selectedBooking.agency && (
                    <div className="space-y-2">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                        <Building2 className="size-3.5 text-primary" />
                        Agency Support & Office Contact
                      </h4>
                      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground">
                            {selectedBooking.agency.name}
                          </p>
                          <Badge variant="softInfo" size="sm">
                            Fulfilling Agency
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                          {selectedBooking.agency.phone && (
                            <a
                              href={`tel:${selectedBooking.agency.phone}`}
                              className="flex items-center gap-2 rounded-lg bg-muted/30 p-2 text-primary hover:underline"
                            >
                              <Phone className="size-3.5 shrink-0 text-primary" />
                              <span className="truncate">
                                {selectedBooking.agency.phone}
                              </span>
                            </a>
                          )}
                          {selectedBooking.agency.email && (
                            <a
                              href={`mailto:${selectedBooking.agency.email}`}
                              className="flex items-center gap-2 rounded-lg bg-muted/30 p-2 text-primary hover:underline"
                            >
                              <Mail className="size-3.5 shrink-0 text-primary" />
                              <span className="truncate">
                                {selectedBooking.agency.email}
                              </span>
                            </a>
                          )}
                          {selectedBooking.agency.website && (
                            <a
                              href={
                                selectedBooking.agency.website.startsWith("http")
                                  ? selectedBooking.agency.website
                                  : `https://${selectedBooking.agency.website}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 rounded-lg bg-muted/30 p-2 text-muted-foreground hover:text-foreground hover:underline sm:col-span-2"
                            >
                              <Globe className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate">
                                {selectedBooking.agency.website}
                              </span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1 rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center">
                  <p className="text-xs font-medium text-foreground">
                    Awaiting Agency Confirmation
                  </p>
                  <p className="mx-auto max-w-sm text-[11.5px] text-muted-foreground">
                    Direct phone contacts for your assigned specialist and managing
                    agency will be shown here once your request has been confirmed.
                  </p>
                </div>
              )}

              {selectedBooking.notes && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Booking Request Notes
                  </h4>
                  <p className="rounded-xl border border-border bg-card p-4 text-xs leading-relaxed text-foreground">
                    {selectedBooking.notes}
                  </p>
                </div>
              )}

              {selectedBooking.professional?.bio && (
                <div className="space-y-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    <Sparkles className="size-3.5 text-primary" />
                    About Professional
                  </h4>
                  <p className="rounded-xl border border-border bg-card p-4 text-xs leading-relaxed text-foreground">
                    {selectedBooking.professional.bio}
                  </p>
                </div>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>

      <WorldStreetSignInDialog open={loginModalOpen} onOpenChange={setLoginModalOpen} />
    </div>
  );
}
