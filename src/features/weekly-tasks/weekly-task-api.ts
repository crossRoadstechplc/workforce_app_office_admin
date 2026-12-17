import { apiDownload, apiFetch } from "@/lib/api/api-client";
import type {
  MeetingFilter,
  PageMeta,
  EmployeeRoleFilter,
  WeeklyTask,
  WeeklyTaskEmployee,
  WeeklyTaskEmployeeRow,
  WeeklyTaskLog,
  WeeklyTaskLogAction,
  WeeklyTaskOverview,
  WeeklyTaskReview,
  WeeklyTaskReviewInput,
  WeeklyTaskStatus,
  WeeklyTaskSummary
} from "@/types/weekly-tasks";

const unwrap = async <T>(p: Promise<{ data: T }>) => (await p).data;

export type WeeklyTaskRange = { from: string; to: string };

export type WeeklyTaskScope = WeeklyTaskRange & {
  officeId?: string;
  departmentId?: string;
};

export type WeeklyTaskEmployeeFilters = WeeklyTaskScope & {
  search?: string;
  role?: EmployeeRoleFilter;
  status?: WeeklyTaskStatus | "";
  meeting?: MeetingFilter | "";
  page?: number;
  pageSize?: number;
};

function qs(input: Record<string, string | number | boolean | undefined | null>) {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null || value === "") continue;
    p.set(key, String(value));
  }
  return p.toString();
}

export const weeklyTaskApi = {
  overview: (input: WeeklyTaskScope) =>
    unwrap(apiFetch<{ data: WeeklyTaskOverview }>(`/admin/weekly-tasks/overview?${qs(input)}`)),

  employees: (input: WeeklyTaskEmployeeFilters) =>
    unwrap(
      apiFetch<{ data: { items: WeeklyTaskEmployeeRow[]; meta: PageMeta } }>(`/admin/weekly-tasks/employees?${qs(input)}`)
    ),

  employeeTasks: (employeeId: string, input: WeeklyTaskRange & { includeDeleted?: boolean }) =>
    unwrap(
      apiFetch<{
        data: {
          employee: WeeklyTaskEmployee;
          items: WeeklyTask[];
          summary: WeeklyTaskSummary & { deleted: number };
          reviews: WeeklyTaskReview[];
        };
      }>(`/admin/weekly-tasks/employees/${employeeId}/tasks?${qs(input)}`)
    ),

  employeeLogs: (
    employeeId: string,
    input: WeeklyTaskRange & { action?: WeeklyTaskLogAction | ""; page?: number; pageSize?: number }
  ) =>
    unwrap(
      apiFetch<{ data: { employee: WeeklyTaskEmployee; items: WeeklyTaskLog[]; meta: PageMeta } }>(
        `/admin/weekly-tasks/employees/${employeeId}/logs?${qs(input)}`
      )
    ),

  saveReview: (employeeId: string, input: WeeklyTaskReviewInput) =>
    unwrap(
      apiFetch<{ data: WeeklyTaskReview }>(`/admin/weekly-tasks/employees/${employeeId}/review`, {
        method: "PUT",
        body: JSON.stringify(input)
      })
    ),

  clearReview: (employeeId: string, weekStart: string) =>
    apiFetch<{ data: { cleared: boolean } }>(`/admin/weekly-tasks/employees/${employeeId}/review?${qs({ weekStart })}`, {
      method: "DELETE"
    }),

  exportCsv: (input: Omit<WeeklyTaskEmployeeFilters, "page" | "pageSize">, level: "employees" | "tasks") =>
    apiDownload(
      `/admin/weekly-tasks/export?${qs({ ...input, level })}`,
      `weekly-tasks-${level}-${input.from}_${input.to}.csv`
    )
};
