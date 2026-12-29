import { differenceInCalendarDays, format, formatDistanceToNow, isThisYear, isValid, parseISO } from "date-fns";

export function formatEventDate(iso?: string | null): string {
  if (!iso) return "Date TBD";
  const d = parseISO(iso);
  return isThisYear(d) ? format(d, "EEE, MMM d • h:mm a") : format(d, "EEE, MMM d, yyyy • h:mm a");
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "TBD";
  const d = parseISO(iso);
  return isThisYear(d) ? format(d, "MMM d") : format(d, "MMM d, yyyy");
}

/**
 * Due dates are picked as a plain day and stored as midnight UTC. Read back as
 * a local time, "Jan 10" shows as Jan 9 anywhere west of London.
 */
export function dueDay(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = parseISO(iso.slice(0, 10));
  return isValid(d) ? d : null;
}

export function formatDueDay(iso?: string | null, pattern = "MMM d"): string | null {
  const d = dueDay(iso);
  return d ? format(d, pattern) : null;
}

export function relative(iso?: string | null): string {
  if (!iso) return "—";
  return formatDistanceToNow(parseISO(iso), { addSuffix: true });
}

export function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  return differenceInCalendarDays(parseISO(iso), new Date());
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function parseMoneyToCents(input: string): number {
  const n = Number(String(input).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}
