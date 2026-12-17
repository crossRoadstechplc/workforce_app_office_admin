import { addDays, addWeeks, endOfWeek, format, getISOWeek, getISOWeeksInYear, getISOWeekYear, parseISO, startOfISOWeekYear, startOfWeek } from "date-fns";

/** Weeks run Monday–Sunday and are numbered the ISO-8601 way, matching the backend. */
const WEEK = { weekStartsOn: 1 as const };

/** The admin views one week at a time (the weekly meeting). */
export type Period = {
  /** Anchor date (YYYY-MM-DD): any day in the selected week. */
  anchor: string;
};

export const toKey = (d: Date) => format(d, "yyyy-MM-dd");
export const todayKey = () => toKey(new Date());

export function weekStartKey(key: string) {
  return toKey(startOfWeek(parseISO(key), WEEK));
}

export function defaultPeriod(): Period {
  return { anchor: todayKey() };
}

export function periodRange(period: Period): { from: string; to: string } {
  const anchor = parseISO(period.anchor);
  return { from: toKey(startOfWeek(anchor, WEEK)), to: toKey(endOfWeek(anchor, WEEK)) };
}

/** ISO week number and week-year of a date key. */
export function isoWeek(key: string) {
  const d = parseISO(key);
  return { week: getISOWeek(d), year: getISOWeekYear(d) };
}

/** "Dec 14 – 20, 2026" / "Nov 30 – Dec 6, 2026" */
export function weekDates(weekStart: string) {
  const a = parseISO(weekStart);
  const b = addDays(a, 6);
  const range = a.getMonth() === b.getMonth() ? `${format(a, "MMM d")} – ${format(b, "d")}` : `${format(a, "MMM d")} – ${format(b, "MMM d")}`;
  return `${range}, ${format(b, "yyyy")}`;
}

/** "Week 51 · Dec 14 – 20, 2026" */
export function weekLabel(weekStart: string) {
  return `Week ${isoWeek(weekStart).week} · ${weekDates(weekStart)}`;
}

/** All weeks of an ISO week-year (52 or 53), Monday keys. */
export function weeksOfYear(isoYear: number) {
  const first = startOfISOWeekYear(new Date(isoYear, 0, 4));
  const count = getISOWeeksInYear(first);
  return Array.from({ length: count }, (_, i) => {
    const start = toKey(addWeeks(first, i));
    return { number: i + 1, weekStart: start, label: `Week ${i + 1} · ${weekDates(start)}` };
  });
}

export function periodLabel(period: Period) {
  return weekLabel(periodRange(period).from);
}

export const STATUS_LABEL = {
  PLANNED: "Planned",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  BLOCKED: "Blocked"
} as const;

export const PRIORITY_LABEL = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" } as const;

export const FIELD_LABEL: Record<string, string> = {
  weekStart: "Week",
  title: "Title",
  description: "Description",
  category: "Project / category",
  assignees: "Lead / team",
  status: "Status",
  priority: "Priority",
  plannedHours: "Planned hours",
  actualHours: "Actual hours",
  remarks: "Remarks"
};

export type TaskTree<T> = T & { subtasks: TaskTree<T>[] };

/** Nest sub-tasks (any depth) under their parents, keeping server order. Orphans (parent filtered out) become top-level. */
export function nestTasks<T extends { id: string; parentId: string | null }>(items: T[]): TaskTree<T>[] {
  const nodes = new Map<string, TaskTree<T>>(items.map((t) => [t.id, { ...t, subtasks: [] }]));
  const out: TaskTree<T>[] = [];
  for (const t of items) {
    const node = nodes.get(t.id)!;
    const parent = t.parentId ? nodes.get(t.parentId) : undefined;
    if (parent) parent.subtasks.push(node);
    else out.push(node);
  }
  return out;
}

/** All items below a task, at every level. */
export function allSubtasks<T>(task: TaskTree<T>): TaskTree<T>[] {
  return task.subtasks.flatMap((s) => [s, ...allSubtasks(s)]);
}
