import { employeeReportApi, type ReportRangeInput } from "@/features/employee-reports/employee-report-api";
import { openPdfInNewTab, printPdf, triggerDownload } from "@/lib/pdf/pdf-kit";
import { buildEmployeeReportPdf, employeeReportFilename } from "@/lib/reports/employee-report-pdf";

export type ReportPdfAction = "preview" | "print" | "download";

/** Loads the admin copy (snapshot + this admin's private notes) and renders it to a PDF blob. */
export async function loadAdminReportPdf(reportId: string) {
  const report = await employeeReportApi.get(reportId);
  const blob = await buildEmployeeReportPdf(report, { includePrivateNotes: true });
  return { report, blob, filename: employeeReportFilename(report) };
}

/** Builds an admin-only draft PDF for the period without storing or sending anything. */
export async function buildDraftReportPdf(employeeId: string, input: ReportRangeInput) {
  const report = await employeeReportApi.preview(employeeId, input);
  const blob = await buildEmployeeReportPdf(report, { includePrivateNotes: true });
  return { report, blob, filename: employeeReportFilename(report) };
}

export function applyPdfAction(action: ReportPdfAction, blob: Blob, filename: string) {
  if (action === "preview") openPdfInNewTab(blob);
  else if (action === "print") printPdf(blob);
  else triggerDownload(blob, filename);
}
