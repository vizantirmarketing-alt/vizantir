/**
 * Which calendar day and month a request belongs to, in the time zone the
 * caller passes in. A request belongs to the day and month of its
 * reservation time, for reserving, settling, abandoning and summarising; it
 * is never split, and settling after midnight does not move it. The database
 * computes the same thing at reserve time (assistant_usage_period, 0040).
 * Self-contained: imports nothing outside lib/budget.
 */

export type Period = { day: string; month: string }

/** The local day (YYYY-MM-DD) and month (YYYY-MM-01) of an instant in a time zone. */
export function periodOf(at: Date, timeZone: string): Period {
  const parts: Record<string, string> = {}
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at)) parts[part.type] = part.value
  const day = `${parts.year}-${parts.month}-${parts.day}`
  return { day, month: `${day.slice(0, 7)}-01` }
}
