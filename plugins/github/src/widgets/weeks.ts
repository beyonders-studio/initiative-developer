/** Weeks as the Delivery tiles count them: from Monday, in UTC, named by that Monday. */

export const DAY = 86_400_000;
export const WEEK = 7 * DAY;

/** The week a time falls in, as its Monday's `YYYY-MM-DD`. */
export function weekOf(time: number): string {
  const day = new Date(time);
  const monday = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return new Date(monday).toISOString().slice(0, 10);
}
