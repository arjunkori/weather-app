/**
 * Convert an ISO calendar date string ("YYYY-MM-DD") into a UTC-midnight Date
 * suitable for a Postgres DATE column. Using UTC avoids the off-by-one-day
 * shifts that occur when the server's local timezone is behind/ahead of UTC.
 */
export function toUtcDateOnly(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

/** Format a Date (stored as a UTC DATE) back into a "YYYY-MM-DD" string. */
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whole hours elapsed between two instants (positive when `to` is after `from`). */
export function hoursBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / (1000 * 60 * 60);
}
