"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, History } from "lucide-react";
import { TenantOpsGate } from "@/components/auth/role-gates";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PeriodFilter } from "@/components/weekly-tasks/period-filter";
import { CompletionBar } from "@/components/weekly-tasks/task-badges";
import { EmployeeWeekSheet } from "@/components/weekly-tasks/employee-week-sheet";
import { MeetingReviewPanel } from "@/components/weekly-tasks/meeting-review";
import { TaskLogTimeline } from "@/components/weekly-tasks/task-log-timeline";
import {
  defaultPeriod,
  periodLabel,
  periodRange,
  type Period
} from "@/features/weekly-tasks/period";
import { weeklyTaskApi } from "@/features/weekly-tasks/weekly-task-api";
import { cn } from "@/lib/utils/cn";
import type { WeeklyTask } from "@/types/weekly-tasks";

type Search = { from?: string; to?: string };

export default function EmployeeTasksPage({
  params,
  searchParams
}: {
  params: Promise<{ employeeId: string }>;
  searchParams: Promise<Search>;
}) {
  const { employeeId } = use(params);
  const search = use(searchParams);
  return (
    <TenantOpsGate>
      <EmployeeTasksInner employeeId={employeeId} initial={search} />
    </TenantOpsGate>
  );
}

const isKey = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));

/** Open on the list page's week (its ?from=). */
function periodFromSearch({ from }: Search): Period {
  return isKey(from) ? { anchor: from! } : defaultPeriod();
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-3 py-2">
      <div className="truncate text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={cn("mt-0.5 text-lg font-bold tabular-nums text-slate-900", tone)}>{value}</div>
    </div>
  );
}

function EmployeeTasksInner({ employeeId, initial }: { employeeId: string; initial: Search }) {
  const [period, setPeriod] = useState<Period>(() => periodFromSearch(initial));
  const [tab, setTab] = useState<"sheets" | "log">("sheets");
  const [showDeleted, setShowDeleted] = useState(false);

  const { from, to } = periodRange(period);
  const validRange = from <= to;

  const q = useQuery({
    queryKey: ["weekly-tasks-employee", employeeId, from, to, showDeleted],
    queryFn: () => weeklyTaskApi.employeeTasks(employeeId, { from, to, includeDeleted: showDeleted }),
    enabled: validRange,
    placeholderData: keepPreviousData
  });

  const byWeek = useMemo(() => {
    const map = new Map<string, WeeklyTask[]>();
    for (const t of q.data?.items ?? []) {
      const list = map.get(t.weekStart) ?? [];
      list.push(t);
      map.set(t.weekStart, list);
    }
    return map;
  }, [q.data]);

  // One week at a time: always shown, even when empty.
  const weeks = validRange ? [from] : [];

  const emp = q.data?.employee;
  const s = q.data?.summary;
  const backHref = `/task-operations`;

  return (
    <div className="space-y-5">
      <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="size-4" />
        Task Operations
      </Link>

      {/* Employee header */}
      <Card className="p-5">
        {q.isLoading && !emp ? (
          <Skeleton className="h-20" />
        ) : q.isError && !emp ? (
          <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
        ) : emp ? (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-base font-semibold text-blue-700">
                {(emp.firstName[0] ?? "") + (emp.lastName[0] ?? "")}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold tracking-tight text-slate-950">{emp.fullName}</h1>
                <p className="truncate text-sm text-slate-500">
                  {[emp.employeeCode, emp.jobTitle, emp.office?.name, emp.department?.name].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            {s && (
              <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-4 lg:w-auto">
                <Stat label="Tasks" value={s.total} />
                <Stat label="Sub-tasks" value={`${s.subtasks.done}/${s.subtasks.total}`} />
                <Stat label="Done" value={s.byStatus.DONE} tone="text-emerald-700" />
                <Stat label="Blocked" value={s.byStatus.BLOCKED} tone={s.byStatus.BLOCKED ? "text-red-700" : undefined} />
              </div>
            )}
          </div>
        ) : null}
        {s && (
          <div className="mt-4 max-w-sm">
            <div className="mb-1 text-xs text-slate-500">Completion · {periodLabel(period)}</div>
            <CompletionBar value={s.completionRate} />
          </div>
        )}
      </Card>

      {/* Period + view controls */}
      <Card className="flex flex-col gap-4 p-4 lg:flex-row lg:items-end lg:justify-between">
        <PeriodFilter value={period} onChange={setPeriod} className="lg:max-w-2xl lg:flex-1" />
        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(
              [
                ["sheets", "Weekly sheets", CalendarDays],
                ["log", "Activity log", History]
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition",
                  tab === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                )}
              >
                <Icon className="size-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {tab === "sheets" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <Checkbox checked={showDeleted} onChange={(e) => setShowDeleted(e.currentTarget.checked)} />
              Show deleted tasks
            </label>
          </div>

          {q.isLoading ? (
            <Skeleton className="h-80" />
          ) : q.isError ? (
            <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
          ) : weeks.length === 0 ? (
            <Card>
              <EmptyState title="No tasks this week" description="This employee has not added any tasks for this week." />
            </Card>
          ) : (
            weeks.map((w) => (
              <EmployeeWeekSheet
                key={w}
                weekStart={w}
                tasks={byWeek.get(w) ?? []}
                footer={
                  emp && (
                    <MeetingReviewPanel
                      employee={{ id: emp.id, name: emp.fullName }}
                      weekStart={w}
                      review={q.data?.reviews.find((r) => r.weekStart === w) ?? null}
                    />
                  )
                }
              />
            ))
          )}
        </div>
      ) : (
        <Card className="p-6">{validRange && <TaskLogTimeline employeeId={employeeId} from={from} to={to} />}</Card>
      )}
    </div>
  );
}
