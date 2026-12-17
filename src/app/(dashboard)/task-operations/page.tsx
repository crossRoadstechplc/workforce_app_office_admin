"use client";

import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ChevronDown, Download, Eye, History, Search } from "lucide-react";
import { toast } from "sonner";
import { TenantOpsGate } from "@/components/auth/role-gates";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown-menu";
import { ErrorState } from "@/components/ui/error-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableEmpty, TableHead, TableRow, TableShell, Td, Th } from "@/components/ui/table-shell";
import { TablePagination } from "@/components/ui/table-pagination";
import { OfficeFilter } from "@/components/ops/office-filter";
import { PeriodFilter } from "@/components/weekly-tasks/period-filter";
import { MEETING_LABEL, MeetingCounts } from "@/components/weekly-tasks/meeting-review";
import { CompletionBar } from "@/components/weekly-tasks/task-badges";
import { TaskLogDialog } from "@/components/weekly-tasks/task-log-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { tenantContextApi } from "@/features/context/tenant-context-api";
import { defaultPeriod, periodLabel, periodRange, STATUS_LABEL, type Period } from "@/features/weekly-tasks/period";
import { weeklyTaskApi } from "@/features/weekly-tasks/weekly-task-api";
import { cn } from "@/lib/utils/cn";
import type {
  EmployeeRoleFilter,
  MeetingFilter,
  WeeklyMeetingStatus,
  WeeklyTaskEmployeeRow,
  WeeklyTaskStatus
} from "@/types/weekly-tasks";

export default function TaskOperationsPage() {
  return (
    <TenantOpsGate>
      <TaskOperationsInner />
    </TenantOpsGate>
  );
}

const ROLE_TABS: Array<{ value: EmployeeRoleFilter; label: string }> = [
  { value: "all", label: "All employees" },
  { value: "supervisors", label: "Supervisors only" }
];

function Kpi({ label, value, helper, tone = "default" }: { label: string; value: string | number; helper?: string; tone?: "default" | "success" | "warning" | "danger" }) {
  const toneCls = {
    default: "text-slate-950",
    success: "text-emerald-700",
    warning: "text-amber-700",
    danger: "text-red-700"
  }[tone];
  return (
    <Card className="min-w-0 p-4">
      <div className="truncate text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={cn("mt-1.5 text-2xl font-bold tabular-nums", toneCls)}>{value}</div>
      {helper && <div className="mt-1 truncate text-xs text-slate-500">{helper}</div>}
    </Card>
  );
}

function TaskOperationsInner() {
  const { isOfficeAdmin } = useAuth();
  const showOfficeFilter = !isOfficeAdmin;

  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const [officeId, setOfficeId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [status, setStatus] = useState<WeeklyTaskStatus | "">("");
  const [role, setRole] = useState<EmployeeRoleFilter>("all");
  const [meeting, setMeeting] = useState<MeetingFilter | "">("");
  const [searchInput, setSearchInput] = useState("");
  const search = useDeferredValue(searchInput.trim());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [logFor, setLogFor] = useState<{ id: string; name: string; code?: string } | null>(null);
  const [exporting, setExporting] = useState(false);

  const { from, to } = periodRange(period);
  const validRange = from <= to;
  const scope = useMemo(() => ({ from, to, officeId, departmentId }), [from, to, officeId, departmentId]);

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  const ctx = useQuery({ queryKey: ["tenant-context"], queryFn: tenantContextApi.get });
  const departments = ctx.data?.departments ?? [];

  const overview = useQuery({
    queryKey: ["weekly-tasks-overview", scope],
    queryFn: () => weeklyTaskApi.overview(scope),
    enabled: validRange,
    placeholderData: keepPreviousData
  });

  const listInput = { ...scope, search, status, role, meeting, page, pageSize };
  const employees = useQuery({
    queryKey: ["weekly-tasks-employees", listInput],
    queryFn: () => weeklyTaskApi.employees(listInput),
    enabled: validRange,
    placeholderData: keepPreviousData
  });

  async function exportCsv(level: "employees" | "tasks") {
    setExporting(true);
    try {
      await weeklyTaskApi.exportCsv({ ...scope, search, status, role, meeting }, level);
    } catch (e) {
      toast.error((e as Error).message || "Export failed");
    } finally {
      setExporting(false);
    }
  }

  const o = overview.data;
  const totals = o?.totals;

  return (
    <div className="space-y-5">
      <div className="space-y-5 print:hidden">
      <PageHeader
        title="Task Operations"
        action={
          <Dropdown>
            <DropdownTrigger asChild>
              <Button variant="outline" disabled={exporting || !validRange}>
                <Download className="size-4" />
                Export CSV
                <ChevronDown className="size-4 text-slate-400" />
              </Button>
            </DropdownTrigger>
            <DropdownContent align="end">
              <DropdownItem onSelect={() => exportCsv("employees")}>Employee summary</DropdownItem>
              <DropdownItem onSelect={() => exportCsv("tasks")}>All task rows</DropdownItem>
            </DropdownContent>
          </Dropdown>
        }
      />

      <FilterBar>
        <PeriodFilter value={period} onChange={resetPage(setPeriod)} className="sm:col-span-2 xl:min-w-[25rem]" />
        <OfficeFilter value={officeId} onChange={resetPage(setOfficeId)} visible={showOfficeFilter} />
        <div className="w-full min-w-0 space-y-1.5 xl:w-48">
          <Label>Department</Label>
          <Select value={departmentId} onChange={(e) => resetPage(setDepartmentId)(e.target.value)}>
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full min-w-0 space-y-1.5 xl:w-40">
          <Label>Task status</Label>
          <Select value={status} onChange={(e) => resetPage(setStatus)(e.target.value as WeeklyTaskStatus | "")}>
            <option value="">Any status</option>
            {(Object.keys(STATUS_LABEL) as WeeklyTaskStatus[]).map((s) => (
              <option key={s} value={s}>
                Has {STATUS_LABEL[s].toLowerCase()}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full min-w-0 space-y-1.5 xl:w-40">
          <Label>Meeting</Label>
          <Select value={meeting} onChange={(e) => resetPage(setMeeting)(e.target.value as MeetingFilter | "")}>
            <option value="">Any</option>
            {(Object.keys(MEETING_LABEL) as WeeklyMeetingStatus[]).map((m) => (
              <option key={m} value={m}>
                {MEETING_LABEL[m]}
              </option>
            ))}
            <option value="PENDING">Not reviewed</option>
          </Select>
        </div>
        <div className="w-full min-w-0 space-y-1.5 xl:min-w-[14rem] xl:flex-1">
          <Label>Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Name, code or job title"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </FilterBar>

      {/* KPIs */}
      {overview.isError ? (
        <ErrorState message={(overview.error as Error).message} onRetry={() => overview.refetch()} />
      ) : !o || !totals ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Kpi
            label="Tasks"
            value={totals.total}
            helper={`${totals.byStatus.DONE} done · sub-tasks ${totals.subtasks.done}/${totals.subtasks.total}`}
          />
          <Kpi label="Completion" value={`${totals.completionRate}%`} helper="Done ÷ all tasks" tone="success" />
          <Kpi label="Blocked" value={totals.byStatus.BLOCKED} helper="Need attention" tone={totals.byStatus.BLOCKED ? "danger" : "default"} />
          <Kpi
            label="Meetings reviewed"
            value={o.meetings.DONE + o.meetings.PARTIAL + o.meetings.NOT_DONE}
            helper={`${o.meetings.DONE} done · ${o.meetings.PARTIAL} partial · ${o.meetings.NOT_DONE} not done`}
            tone={o.meetings.NOT_DONE ? "warning" : "default"}
          />
        </div>
      )}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Employees" className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {ROLE_TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={role === t.value}
                onClick={() => resetPage(setRole)(t.value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition",
                  role === t.value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-xs font-medium text-slate-600">{periodLabel(period)}</p>
        </div>

        {employees.isError ? (
          <ErrorState message={(employees.error as Error).message} onRetry={() => employees.refetch()} />
        ) : (
          <EmployeeTable
            rows={employees.data?.items}
            loading={employees.isLoading}
            showOffice={showOfficeFilter}
            from={from}
            to={to}
            onLog={(row) => setLogFor({ id: row.employee.id, name: row.employee.fullName, code: row.employee.employeeCode })}
            footer={
              employees.data && (
                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  total={employees.data.meta.total}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                  pageSizeOptions={[10, 25, 50, 100]}
                  noun="employees"
                />
              )
            }
          />
        )}
      </div>

      <TaskLogDialog employee={logFor} period={period} onOpenChange={(open) => !open && setLogFor(null)} />
    </div>
  );
}

function detailHref(employeeId: string, from: string, to: string) {
  return `/task-operations/${employeeId}?from=${from}&to=${to}`;
}

function EmployeeTable({
  rows,
  loading,
  showOffice,
  from,
  to,
  onLog,
  footer
}: {
  rows?: WeeklyTaskEmployeeRow[];
  loading: boolean;
  showOffice: boolean;
  from: string;
  to: string;
  onLog: (row: WeeklyTaskEmployeeRow) => void;
  footer?: React.ReactNode;
}) {
  const colCount = showOffice ? 11 : 10;

  const actions = (row: WeeklyTaskEmployeeRow) => (
    <div className="flex items-center justify-end gap-1">
      <Button asChild size="sm" variant="ghost" className="h-8 px-2" title="Open weekly sheets">
        <Link href={detailHref(row.employee.id, from, to)} aria-label={`Open ${row.employee.fullName}`}>
          <Eye className="size-4" />
        </Link>
      </Button>
      <Button size="sm" variant="ghost" className="h-8 px-2" title="Activity log" aria-label={`Activity log for ${row.employee.fullName}`} onClick={() => onLog(row)}>
        <History className="size-4" />
      </Button>
    </div>
  );

  return (
    <>
      {/* Desktop table */}
      <TableShell className="hidden md:block" footer={footer}>
        <Table>
          <TableHead>
            <tr>
              <Th>Employee</Th>
              {showOffice && <Th>Office</Th>}
              <Th>Department</Th>
              <Th className="text-right">Tasks</Th>
              <Th className="text-right">Done</Th>
              <Th className="text-right">In progress</Th>
              <Th className="text-right">Blocked</Th>
              <Th>Completion</Th>
              <Th>Meeting</Th>
              <Th>Last activity</Th>
              <Th className="text-right">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </TableHead>
          <TableBody>
            {loading ? (
              Array.from({ length: 6 }, (_, i) => (
                <tr key={i}>
                  <td colSpan={colCount} className="px-4 py-3">
                    <Skeleton className="h-6" />
                  </td>
                </tr>
              ))
            ) : !rows?.length ? (
              <TableEmpty colSpan={colCount}>No employees match these filters.</TableEmpty>
            ) : (
              rows.map((row) => {
                const s = row.stats;
                const none = s.total === 0;
                return (
                  <TableRow key={row.employee.id} className={cn(none && "bg-amber-50/30")}>
                    <Td>
                      <Link href={detailHref(row.employee.id, from, to)} className="group block min-w-0">
                        <div className="truncate font-medium text-slate-900 group-hover:text-blue-700">{row.employee.fullName}</div>
                        <div className="truncate text-xs text-slate-500">
                          {row.employee.employeeCode}
                          {row.employee.jobTitle ? ` · ${row.employee.jobTitle}` : ""}
                        </div>
                      </Link>
                    </Td>
                    {showOffice && <Td className="whitespace-nowrap text-slate-600">{row.employee.office?.name ?? "—"}</Td>}
                    <Td className="whitespace-nowrap text-slate-600">{row.employee.department?.name ?? "—"}</Td>
                    <Td className="text-right font-semibold tabular-nums">
                      {none ? <span className="text-xs font-medium text-amber-700">None</span> : s.total}
                    </Td>
                    <Td className="text-right tabular-nums text-slate-700">{s.byStatus.DONE}</Td>
                    <Td className="text-right tabular-nums text-slate-700">{s.byStatus.IN_PROGRESS}</Td>
                    <Td className={cn("text-right tabular-nums", s.byStatus.BLOCKED ? "font-semibold text-red-700" : "text-slate-700")}>
                      {s.byStatus.BLOCKED}
                    </Td>
                    <Td>
                      <CompletionBar value={s.completionRate} />
                    </Td>
                    <Td>
                      <MeetingCounts meeting={row.meeting} />
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-slate-500">
                      {row.lastActivityAt ? formatDistanceToNow(new Date(row.lastActivityAt), { addSuffix: true }) : "—"}
                    </Td>
                    <Td className="py-2">{actions(row)}</Td>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableShell>

      {/* Mobile cards */}
      <div className="space-y-2 md:hidden">
        {loading ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28" />)
        ) : !rows?.length ? (
          <Card className="p-8 text-center text-sm text-slate-500">No employees match these filters.</Card>
        ) : (
          rows.map((row) => {
            const s = row.stats;
            return (
              <Card key={row.employee.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={detailHref(row.employee.id, from, to)} className="min-w-0">
                    <div className="truncate font-medium text-slate-900">{row.employee.fullName}</div>
                    <div className="truncate text-xs text-slate-500">
                      {row.employee.employeeCode}
                      {showOffice && row.employee.office ? ` · ${row.employee.office.name}` : ""}
                      {row.employee.department ? ` · ${row.employee.department.name}` : ""}
                    </div>
                  </Link>
                  {actions(row)}
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  Meeting <MeetingCounts meeting={row.meeting} />
                </div>
                {s.total === 0 ? (
                  <p className="mt-3 text-xs font-medium text-amber-700">No tasks this week</p>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                      {[
                        ["Tasks", s.total],
                        ["Done", s.byStatus.DONE],
                        ["In progress", s.byStatus.IN_PROGRESS],
                        ["Blocked", s.byStatus.BLOCKED]
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-slate-50 py-1.5">
                          <div className="font-semibold tabular-nums text-slate-900">{value}</div>
                          <div className="text-slate-500">{label}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3">
                      <CompletionBar value={s.completionRate} />
                    </div>
                  </>
                )}
              </Card>
            );
          })
        )}
        {footer && <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">{footer}</div>}
      </div>
    </>
  );
}
