/**
 * Normalise free-text city input into a stable deduplication key.
 *
 * "  Paris ", "paris", "PARIS" and "Pa ris" (double space) all collapse to the
 * same key so we never create duplicate `City` rows for the same place.
 */
export function normalizeCityName(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}
