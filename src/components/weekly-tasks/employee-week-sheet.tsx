"use client";

import { format } from "date-fns";
import { Square, SquareCheck } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { STATUS_LABEL, allSubtasks, nestTasks, weekLabel } from "@/features/weekly-tasks/period";
import { LateBadge, TaskStatusBadge } from "@/components/weekly-tasks/task-badges";
import type { WeeklyTask, WeeklyTaskWithSubtasks } from "@/types/weekly-tasks";

function Check({ done, className }: { done: boolean; className?: string }) {
  const Icon = done ? SquareCheck : Square;
  return (
    <Icon
      className={cn("size-4 shrink-0", done ? "text-emerald-600" : "text-slate-400", className)}
      aria-label={done ? "Done" : "Not done"}
    />
  );
}


function hoursText(t: WeeklyTask) {
  if (t.plannedHours === null && t.actualHours === null) return null;
  return `${t.actualHours ?? "—"} / ${t.plannedHours ?? "—"} h`;
}

/** Sub-task checklist; sub-tasks of a sub-task are indented one more step. */
function SubtaskList({ items }: { items: WeeklyTaskWithSubtasks[] }) {
  if (!items.length) return null;
  return (
    <ul className="mt-1.5 space-y-1 border-l border-slate-200 pl-4">
      {items.map((s) => (
        <li key={s.id} className={cn("text-sm", s.deletedAt && "opacity-60")}>
          <div className="flex items-start gap-2">
            <Check done={s.status === "DONE"} className="mt-0.5" />
            <span
              className={cn("min-w-0 flex-1", s.status === "DONE" ? "text-slate-500" : "text-slate-800", s.deletedAt && "line-through")}
            >
              {s.title}
            </span>
            {(s.status === "IN_PROGRESS" || s.status === "BLOCKED") && (
              <span className={cn("shrink-0 text-xs font-medium", s.status === "BLOCKED" ? "text-red-700" : "text-blue-700")}>
                {STATUS_LABEL[s.status]}
              </span>
            )}
          </div>
          <SubtaskList items={s.subtasks} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Meeting-style list: each task with its lead/team on one line, sub-tasks as a checklist below.
 * Mirrors the "This week's tasks" document the PM keeps.
 */
export function TaskSheetList({ tasks }: { tasks: WeeklyTaskWithSubtasks[] }) {
  if (!tasks.length) return <p className="py-3 text-sm italic text-slate-400">No tasks for this week.</p>;
  return (
    <ul className="space-y-3">
      {tasks.map((t) => {
        const deleted = Boolean(t.deletedAt);
        const subsLiveList = allSubtasks(t).filter((s) => !s.deletedAt);
        const subsDone = subsLiveList.filter((s) => s.status === "DONE").length;
        const subsLive = subsLiveList.length;
        const hours = hoursText(t);
        return (
          <li key={t.id} className={cn("break-inside-avoid", deleted && "opacity-60")}>
            <div className="flex items-start gap-2">
              <Check done={t.status === "DONE"} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className={cn("font-semibold text-slate-900", deleted && "line-through")}>{t.title}</span>
                  {t.assignees && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{t.assignees}</span>
                    </>
                  )}
                  {t.category && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{t.category}</span>}
                  <span className="print:hidden">
                    <TaskStatusBadge status={t.status} />
                  </span>
                  {t.isLateEntry && <LateBadge />}
                  {deleted && <span className="text-xs font-medium text-red-600">Deleted {format(new Date(t.deletedAt!), "MMM d, HH:mm")}</span>}
                </div>
                {(t.description || hours || subsLive > 0) && (
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                    {t.description && <span className="max-w-2xl">{t.description}</span>}
                    {subsLive > 0 && (
                      <span className="tabular-nums">
                        {subsDone}/{subsLive} done
                      </span>
                    )}
                    {hours && <span className="tabular-nums">{hours}</span>}
                  </div>
                )}
                {t.remarks && <p className="mt-0.5 text-xs italic text-slate-500">Note: {t.remarks}</p>}
                <SubtaskList items={t.subtasks} />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function WeekTotals({ tasks }: { tasks: WeeklyTask[] }) {
  const live = tasks.filter((t) => !t.deletedAt);
  const top = live.filter((t) => !t.parentId);
  const subs = live.filter((t) => t.parentId);
  const done = top.filter((t) => t.status === "DONE").length;
  const blocked = top.filter((t) => t.status === "BLOCKED").length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
      <span>
        <b className="font-semibold tabular-nums text-slate-900">{top.length}</b> tasks · <b className="font-semibold tabular-nums text-slate-900">{done}</b> done
      </span>
      {subs.length > 0 && (
        <span>
          Sub-tasks <b className="font-semibold tabular-nums text-slate-900">{subs.filter((s) => s.status === "DONE").length}/{subs.length}</b>
        </span>
      )}
      {blocked > 0 && <span className="font-medium text-red-700">{blocked} blocked</span>}
    </div>
  );
}

/** One employee's sheet for one week (read-only). */
export function EmployeeWeekSheet({
  weekStart,
  tasks,
  footer
}: {
  weekStart: string;
  tasks: WeeklyTask[];
  /** E.g. the meeting review panel for this week. */
  footer?: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <header className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-sm font-semibold text-slate-900">{weekLabel(weekStart)}</h3>
        <WeekTotals tasks={tasks} />
      </header>
      <div className="px-4 py-4">
        <TaskSheetList tasks={nestTasks(tasks)} />
        {footer && <div className="mt-4">{footer}</div>}
      </div>
    </section>
  );
}
