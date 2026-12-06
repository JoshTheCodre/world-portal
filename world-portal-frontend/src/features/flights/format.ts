/**
 * LetsFG gives flight times as the airport's local time without an offset
 * ("2026-12-20T09:05:00"). They are shown as written — converting through a
 * Date would move them into the viewer's timezone and show the wrong time.
 */
export function localTime(iso: string): string {
  const match = /T(\d{2}):(\d{2})/.exec(iso);
  return match ? `${match[1]}:${match[2]}` : "";
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Sun 20 Dec" from the date part, with no timezone shift. */
export function localDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return "";
  const [, y, m, d] = match;
  const weekday = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).getUTCDay();
  return `${DAYS[weekday]} ${Number(d)} ${MONTHS[Number(m) - 1]}`;
}

/** Whole days between departure and arrival dates, for "+1". */
export function dayOffset(departIso: string, arriveIso: string): number {
  const day = (iso: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return match
      ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : 0;
  };
  return Math.round((day(arriveIso) - day(departIso)) / 86_400_000);
}

/** 390 → "6h 30m". */
export function duration(minutes: number | null): string {
  if (minutes === null) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "35.7" → "$35.70": what is charged, always to the cent. */
export function usd(amount: string | number): string {
  return USD.format(Number(amount));
}

const NAIRA = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

/** "57120" → "₦57,120": a whole-naira estimate, never charged. */
export function nairaEstimate(amount: string | number): string {
  return NAIRA.format(Math.round(Number(amount)));
}

/** Seconds left until an ISO instant, never negative. */
export function secondsUntil(iso: string, now = Date.now()): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
}

/** 754 → "12:34". */
export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** "5" → "5", "7.50" → "7.5": a percentage as people write it. */
export function percent(value: string): string {
  return String(Number(value));
}
