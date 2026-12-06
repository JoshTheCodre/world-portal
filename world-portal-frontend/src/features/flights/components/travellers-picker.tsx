"use client";

import * as React from "react";

import { ChevronDown, Minus, Plus, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { flights as copy } from "@/content/flights";
import {
  fieldBox,
  fieldLabel,
  fieldSlot,
} from "@/features/flights/components/field-box";
import { cn } from "@/lib/utils";

export type Cabin = keyof typeof copy.form.cabins;

export type Travellers = {
  adults: number;
  childAges: number[];
  infants: number;
  cabin: Cabin;
};

/** The same limits as the search schema; an infant sits on an adult's lap. */
export const travellerLimits = {
  adults: { min: 1, max: 9 },
  children: { min: 0, max: 8 },
  infants: { min: 0, max: 4 },
} as const;

/** "2 adults, 1 child · Economy" */
export function travellersText(t: Travellers) {
  return `${copy.results.summary.travellers(t.adults, t.childAges.length, t.infants)} · ${copy.form.cabins[t.cabin]}`;
}

/**
 * Who is flying and in which cabin, in one box: steppers for each kind of
 * traveller, each child's age, and the cabin. It replaces four dropdowns.
 */
export function TravellersPicker({
  id,
  value,
  onChange,
  error,
  className,
}: {
  id: string;
  value: Travellers;
  onChange: (next: Travellers) => void;
  error?: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const errorId = `${id}-error`;
  const maxInfants = Math.min(travellerLimits.infants.max, value.adults);

  const setChildren = (n: number) =>
    onChange({
      ...value,
      childAges: Array.from({ length: n }, (_, i) => value.childAges[i] ?? 8),
    });

  return (
    <div className={cn("grid gap-1.5", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            data-invalid={error ? "" : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              fieldBox,
              fieldSlot,
              "h-full w-full text-left focus-visible:outline-none",
              "focus-visible:border-ring/60 focus-visible:ring-[3px] focus-visible:ring-ring/25",
              "data-invalid:border-destructive/60",
            )}
          >
            <span className={fieldLabel}>{copy.form.travellers}</span>
            <span className="flex items-center gap-2 text-[15px] font-semibold">
              <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{travellersText(value)}</span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform",
                  open && "rotate-180",
                )}
                aria-hidden
              />
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="grid w-[min(22rem,calc(100vw-2rem))] gap-4 rounded-2xl p-5"
          aria-label={copy.form.travellers}
        >
          <Stepper
            id={`${id}-adults`}
            label={copy.form.adults}
            hint={copy.form.adultsHint}
            who={copy.form.who.adults}
            value={value.adults}
            {...travellerLimits.adults}
            onChange={(adults) =>
              onChange({ ...value, adults, infants: Math.min(value.infants, adults) })
            }
          />
          <Stepper
            id={`${id}-children`}
            label={copy.form.children}
            hint={copy.form.childrenHint}
            who={copy.form.who.children}
            value={value.childAges.length}
            {...travellerLimits.children}
            onChange={setChildren}
          />
          {value.childAges.length ? (
            <fieldset className="grid gap-2 rounded-xl bg-muted/60 p-3">
              <legend className="sr-only">{copy.form.childrenAges}</legend>
              <p aria-hidden className="text-[12px] text-muted-foreground">
                {copy.form.childrenAges}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {value.childAges.map((age, i) => (
                  <div key={i} className="grid gap-1">
                    <Label htmlFor={`${id}-child-${i}`} className="text-[12px]">
                      {copy.form.childAge(i + 1)}
                    </Label>
                    <Select
                      value={String(age)}
                      onValueChange={(v) => {
                        const childAges = [...value.childAges];
                        childAges[i] = Number(v);
                        onChange({ ...value, childAges });
                      }}
                    >
                      <SelectTrigger id={`${id}-child-${i}`} className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 10 }, (_, n) => n + 2).map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </fieldset>
          ) : null}
          <Stepper
            id={`${id}-infants`}
            label={copy.form.infants}
            hint={copy.form.infantsHint}
            who={copy.form.who.infants}
            value={value.infants}
            min={travellerLimits.infants.min}
            max={maxInfants}
            onChange={(infants) => onChange({ ...value, infants })}
          />
          <div className="grid gap-2 border-t border-border/70 pt-4">
            <p id={`${id}-cabin`} className="text-[13px] font-semibold">
              {copy.form.cabin}
            </p>
            <div
              role="radiogroup"
              aria-labelledby={`${id}-cabin`}
              className="grid grid-cols-2 gap-2"
            >
              {(Object.keys(copy.form.cabins) as Cabin[]).map((cabin) => (
                <button
                  key={cabin}
                  type="button"
                  role="radio"
                  aria-checked={value.cabin === cabin}
                  onClick={() => onChange({ ...value, cabin })}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    value.cabin === cabin
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border/80 hover:border-primary/50",
                  )}
                >
                  {copy.form.cabins[cabin]}
                </button>
              ))}
            </div>
          </div>
          <Button type="button" size="sm" onClick={() => setOpen(false)}>
            {copy.form.travellersDone}
          </Button>
        </PopoverContent>
      </Popover>
      {error ? (
        <p id={errorId} className="text-[11.5px] text-destructive-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** One kind of traveller: its name, who counts as one, and − n + buttons. */
function Stepper({
  id,
  label,
  hint,
  who,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  who: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div role="group" aria-labelledby={id} className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p id={id} className="text-[13.5px] font-semibold">
          {label}
        </p>
        <p className="text-[12px] text-muted-foreground">{hint}</p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        className="rounded-full"
        aria-label={copy.form.remove(who)}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus className="size-4" />
      </Button>
      <output
        aria-live="polite"
        className="w-6 text-center text-[15px] font-semibold tabular-nums"
      >
        {value}
      </output>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        className="rounded-full"
        aria-label={copy.form.add(who)}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}
