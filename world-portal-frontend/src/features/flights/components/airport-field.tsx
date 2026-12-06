"use client";

import * as React from "react";

import { Plane } from "lucide-react";

import { Input } from "@/components/ui/input";
import { flights as copy } from "@/content/flights";
import { usePlaces } from "@/features/flights/api/use-flights";
import type { Place } from "@/features/flights/types";
import { useDebounce } from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";

const label = (p: Place) => `${p.city ?? p.name} (${p.iataCode})`;

/**
 * What each code was last shown as ("Lagos (LOS)"), so a code set from
 * outside the field (Swap, a popular route) still reads as a place.
 */
const shownAs = new Map<string, string>();

/** Teach the field how to show a code it hasn't been picked from. */
export function rememberPlace(code: string, city: string) {
  shownAs.set(code, `${city} (${code})`);
}

/**
 * A city/airport picker: type two letters, choose from the suggestions.
 * The form only ever receives a 3-letter code; what's typed is just a search.
 */
export function AirportField({
  id,
  value,
  onChange,
  placeholder,
  invalid,
  describedBy,
  className,
}: {
  id: string;
  /** The chosen IATA code, or "". */
  value: string;
  onChange: (code: string) => void;
  placeholder: string;
  invalid?: boolean;
  describedBy?: string;
  /** For the input itself, e.g. borderless inside a joined box. */
  className?: string;
}) {
  const [text, setText] = React.useState(() => shownAs.get(value) ?? value);
  const [shownCode, setShownCode] = React.useState(value);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const query = useDebounce(text, 250);
  const places = usePlaces(open ? query : "");
  const options = places.data ?? [];
  const listId = `${id}-list`;

  // A code set from outside (Swap, a popular route): show that place. Typing
  // clears the code to "", which leaves what is being typed alone.
  if (value !== shownCode) {
    setShownCode(value);
    if (value) setText(shownAs.get(value) ?? value);
  }

  const choose = (place: Place) => {
    shownAs.set(place.iataCode, label(place));
    setText(label(place));
    setShownCode(place.iataCode);
    onChange(place.iataCode);
    setOpen(false);
  };

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && options[active] ? `${listId}-${active}` : undefined
        }
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={className}
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
          if (value) onChange("");
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!open || options.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % options.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i - 1 + options.length) % options.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            choose(options[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && query.trim().length >= 2 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
        >
          {options.length === 0 && !places.isFetching ? (
            <li className="px-3 py-2.5 text-[13px] text-muted-foreground">
              {copy.form.noMatches}
            </li>
          ) : null}
          {options.map((place, index) => {
            return (
              <li
                key={`${place.iataCode}-${place.name}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(place);
                }}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px]",
                  index === active ? "bg-muted text-foreground" : "text-foreground/90",
                )}
              >
                <Plane className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">
                  {place.name}
                  {place.city && place.city !== place.name ? (
                    <span className="text-muted-foreground"> · {place.city}</span>
                  ) : null}
                </span>
                <span className="font-mono text-[12px] font-semibold text-muted-foreground">
                  {place.iataCode}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
