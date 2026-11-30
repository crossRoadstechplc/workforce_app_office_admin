/** Local-calendar date ranges for the report dialogs. All values are YYYY-MM-DD. */

export type DateRange = { from: string; to: string };

export function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const REPORT_PRESETS = [
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "last-3-months", label: "Last 3 months" },
  { id: "this-year", label: "This year" }
] as const;

export type ReportPresetId = (typeof REPORT_PRESETS)[number]["id"];

export function presetRange(id: ReportPresetId, now = new Date()): DateRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = dateKey(now);
  switch (id) {
    case "this-month":
      return { from: dateKey(new Date(y, m, 1)), to: today };
    case "last-month":
      return { from: dateKey(new Date(y, m - 1, 1)), to: dateKey(new Date(y, m, 0)) };
    case "last-3-months":
      return { from: dateKey(new Date(y, m - 2, 1)), to: today };
    case "this-year":
      return { from: dateKey(new Date(y, 0, 1)), to: today };
  }
}

export const MAX_REPORT_DAYS = 366;

/** Inclusive day count, or null when the range is invalid. */
export function rangeDays(r: DateRange) {
  if (!r.from || !r.to) return null;
  const a = Date.parse(`${r.from}T00:00:00Z`);
  const b = Date.parse(`${r.to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return Math.round((b - a) / 86_400_000) + 1;
}

/** Validation message for the range, or null when it can be submitted. */
export function rangeError(r: DateRange, today = dateKey(new Date())): string | null {
  if (!r.from || !r.to) return "Choose a start and end date.";
  if (r.to < r.from) return "End date must be on or after the start date.";
  if (r.from > today) return "The report cannot start in the future.";
  const days = rangeDays({ from: r.from, to: r.to > today ? today : r.to });
  if (days != null && days > MAX_REPORT_DAYS) return `Choose ${MAX_REPORT_DAYS} days or fewer.`;
  return null;
}
