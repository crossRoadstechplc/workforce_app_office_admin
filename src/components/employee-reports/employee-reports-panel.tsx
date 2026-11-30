"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, FileText, Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { TablePagination } from "@/components/ui/table-pagination";
import { Table, TableBody, TableHead, TableRow, TableShell, Td, Th } from "@/components/ui/table-shell";
import { employeeReportApi } from "@/features/employee-reports/employee-report-api";
import { fmtDate } from "@/lib/reports/employee-report-pdf";
import { applyPdfAction, loadAdminReportPdf, type ReportPdfAction } from "@/lib/reports/report-pdf-actions";
import { formatDateTime } from "@/lib/utils/format";
import type { EmployeeReportSummary } from "@/types/employee-report";
import { EmployeeReportDialog } from "./employee-report-dialog";

const PAGE_SIZE = 10;

/** Report history for one employee with preview / print / download / delete. */
export function EmployeeReportsPanel({ employee }: { employee: { id: string; firstName: string; lastName: string } }) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [working, setWorking] = useState<{ id: string; action: ReportPdfAction } | null>(null);

  const reports = useQuery({
    queryKey: ["employee-reports", employee.id, page],
    queryFn: () => employeeReportApi.list(employee.id, page, PAGE_SIZE)
  });

  const remove = useMutation({
    mutationFn: (id: string) => employeeReportApi.remove(id),
    onSuccess: () => {
      toast.success("Report deleted");
      void qc.invalidateQueries({ queryKey: ["employee-reports", employee.id] });
    },
    onError: (e: Error) => toast.error(e.message)
  });

  const run = async (report: EmployeeReportSummary, action: ReportPdfAction) => {
    setWorking({ id: report.id, action });
    try {
      const { blob, filename } = await loadAdminReportPdf(report.id);
      applyPdfAction(action, blob, filename);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the PDF");
    } finally {
      setWorking(null);
    }
  };

  const items = reports.data?.items ?? [];
  const total = reports.data?.meta.total ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Reports sent to this employee. They can download them from the app.</p>
        <Button type="button" size="sm" onClick={() => setCreating(true)}>
          <Plus className="size-4" />
          New report
        </Button>
      </div>

      {reports.isLoading ? (
        <Skeleton className="h-32" />
      ) : reports.isError ? (
        <ErrorState />
      ) : items.length === 0 ? (
        <EmptyState title="No reports yet" description="Generate a report for a date range to share it with the employee." />
      ) : (
        <TableShell
          footer={
            total > PAGE_SIZE ? (
              <TablePagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} noun="reports" />
            ) : null
          }
        >
          <Table>
            <TableHead>
              <tr>
                <Th>Report</Th>
                <Th>Period</Th>
                <Th>Created</Th>
                <Th>Employee viewed</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </TableHead>
            <TableBody>
              {items.map((r) => (
                <TableRow key={r.id}>
                  <Td>
                    <div className="flex items-center gap-2 font-medium text-slate-900">
                      <FileText className="size-4 text-blue-600" />
                      {r.number}
                    </div>
                    {r.remarks ? <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500" title={r.remarks}>{r.remarks}</p> : null}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {fmtDate(r.periodStart)} – {fmtDate(r.periodEnd)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <div>{formatDateTime(r.createdAt)}</div>
                    <div className="text-xs text-slate-500">by {r.createdBy.name}</div>
                  </Td>
                  <Td>
                    {r.viewedAt ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        {formatDateTime(r.viewedAt)}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Not yet</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      {(
                        [
                          ["preview", Eye, "Preview"],
                          ["print", Printer, "Print"],
                          ["download", Download, "Download PDF"]
                        ] as const
                      ).map(([action, Icon, label]) => (
                        <Button
                          key={action}
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 px-0"
                          title={label}
                          aria-label={`${label} ${r.number}`}
                          disabled={!!working}
                          onClick={() => void run(r, action)}
                        >
                          {working?.id === r.id && working.action === action ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Icon className="size-4" />
                          )}
                        </Button>
                      ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 px-0"
                        title="Delete"
                        aria-label={`Delete ${r.number}`}
                        disabled={remove.isPending}
                        onClick={() => {
                          if (confirm(`Delete ${r.number}? The employee will no longer see it.`)) remove.mutate(r.id);
                        }}
                      >
                        <Trash2 className="size-4 text-rose-600" />
                      </Button>
                    </div>
                  </Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableShell>
      )}

      <EmployeeReportDialog
        employee={employee}
        open={creating}
        onOpenChange={(open) => {
          setCreating(open);
          if (!open) setPage(1);
        }}
      />
    </div>
  );
}
