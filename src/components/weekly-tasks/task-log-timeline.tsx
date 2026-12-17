"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ArrowRight } from "lucide-react";
import { weeklyTaskApi } from "@/features/weekly-tasks/weekly-task-api";
import { FIELD_LABEL, PRIORITY_LABEL, STATUS_LABEL, weekLabel } from "@/features/weekly-tasks/period";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination } from "@/components/ui/table-pagination";
import { LogActionBadge } from "@/components/weekly-tasks/task-badges";
import type { WeeklyTaskLog, WeeklyTaskLogAction } from "@/types/weekly-tasks";

function displayValue(field: string, value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "status") return STATUS_LABEL[value as keyof typeof STATUS_LABEL] ?? String(value);
  if (field === "priority") return PRIORITY_LABEL[value as keyof typeof PRIORITY_LABEL] ?? String(value);
  if (field === "weekStart" && typeof value === "string") return weekLabel(value);
  if (field === "plannedHours" || field === "actualHours") return `${value} h`;
  const text = String(value);
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

function LogEntry({ log }: { log: WeeklyTaskLog }) {
  const changes = Object.entries(log.changes ?? {});
  return (
    <li className="relative pb-5 pl-7 last:pb-0">
      <span className="absolute left-[7px] top-6 h-[calc(100%-1rem)] w-px bg-slate-200" aria-hidden />
      <span className="absolute left-0 top-1.5 size-[15px] rounded-full border-2 border-white bg-slate-300 ring-1 ring-slate-200" aria-hidden />
      <div className="flex flex-wrap items-center gap-2">
        <LogActionBadge action={log.action} />
        {log.isSubtask && <span className="text-xs text-slate-500">Sub-task{log.parentTitle ? ` of ${log.parentTitle}` : ""}:</span>}
        <span className="min-w-0 truncate text-sm font-medium text-slate-900">{log.taskTitle || "Untitled task"}</span>
        {log.weekStart && <span className="text-xs text-slate-500">· {weekLabel(log.weekStart)}</span>}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {format(new Date(log.createdAt), "MMM d, yyyy · HH:mm")}
        {log.actor?.email ? ` · ${log.actor.email}` : ""}
      </p>
      {changes.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
          {changes.map(([field, change]) => (
            <li key={field} className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium text-slate-700">{FIELD_LABEL[field] ?? field}:</span>
              <span className="text-slate-500 line-through decoration-slate-300">{displayValue(field, change.from)}</span>
              <ArrowRight className="size-3 text-slate-400" aria-hidden />
              <span className="font-medium text-slate-900">{displayValue(field, change.to)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Paginated change log (add / edit / delete / restore) for one employee within a date range. */
export function TaskLogTimeline({ employeeId, from, to }: { employeeId: string; from: string; to: string }) {
  const [action, setAction] = useState<WeeklyTaskLogAction | "">("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const q = useQuery({
    queryKey: ["weekly-task-logs", employeeId, from, to, action, page],
    queryFn: () => weeklyTaskApi.employeeLogs(employeeId, { from, to, action, page, pageSize }),
    enabled: from <= to
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Changes made between {format(parseISO(from), "MMM d, yyyy")} and {format(parseISO(to), "MMM d, yyyy")}
        </p>
        <Select
          aria-label="Filter by action"
          className="h-9 w-40"
          value={action}
          onChange={(e) => {
            setAction(e.target.value as WeeklyTaskLogAction | "");
            setPage(1);
          }}
        >
          <option value="">All actions</option>
          <option value="CREATED">Added</option>
          <option value="UPDATED">Edited</option>
          <option value="DELETED">Deleted</option>
          <option value="RESTORED">Restored</option>
        </Select>
      </div>

      {q.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
      ) : !q.data?.items.length ? (
        <EmptyState title="No activity" description="No tasks were added, edited or deleted this week." />
      ) : (
        <>
          <ol className="space-y-0">
            {q.data.items.map((log) => (
              <LogEntry key={log.id} log={log} />
            ))}
          </ol>
          {q.data.meta.total > pageSize && (
            <div className="-mx-6 -mb-6">
              <TablePagination page={page} pageSize={pageSize} total={q.data.meta.total} onPageChange={setPage} noun="changes" />
            </div>
          )}
        </>
      )}
    </div>
  );
}
