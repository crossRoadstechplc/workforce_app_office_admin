import { apiFetch } from "@/lib/api/api-client";
import type {
  BulkReportResult,
  EmployeeReportDetail,
  EmployeeReportList,
  EmployeeReportSummary
} from "@/types/employee-report";

export type ReportRangeInput = { from: string; to: string; remarks?: string | null };

/** Backend limit per bulk call (BULK_CHUNK_MAX in employee-report.schemas.ts). */
export const BULK_REPORT_CHUNK = 10;

const unwrap = async <T>(p: Promise<{ data: T }>) => (await p).data;

export const employeeReportApi = {
  create: (employeeId: string, input: ReportRangeInput) =>
    unwrap(
      apiFetch<{ data: EmployeeReportSummary }>(`/admin/employee-reports`, {
        method: "POST",
        body: JSON.stringify({ employeeId, ...input })
      })
    ),
  /** Admin-only draft: nothing is stored and the employee is not notified. */
  preview: (employeeId: string, input: ReportRangeInput) =>
    unwrap(
      apiFetch<{ data: EmployeeReportDetail }>(`/admin/employee-reports/preview`, {
        method: "POST",
        body: JSON.stringify({ employeeId, ...input })
      })
    ),
  createMany: async (employeeIds: string[], input: ReportRangeInput) =>
    (
      await unwrap(
        apiFetch<{ data: { results: BulkReportResult[] } }>(`/admin/employee-reports/bulk`, {
          method: "POST",
          body: JSON.stringify({ employeeIds, ...input })
        })
      )
    ).results,
  list: (employeeId: string, page = 1, pageSize = 10) =>
    unwrap(
      apiFetch<{ data: EmployeeReportList }>(
        `/admin/employee-reports?employeeId=${employeeId}&page=${page}&pageSize=${pageSize}`
      )
    ),
  get: (id: string) => unwrap(apiFetch<{ data: EmployeeReportDetail }>(`/admin/employee-reports/${id}`)),
  remove: (id: string) =>
    unwrap(apiFetch<{ data: { id: string; deleted: boolean } }>(`/admin/employee-reports/${id}`, { method: "DELETE" }))
};
