"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, Eye, FileSearch, FileText, Loader2, Printer, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { employeeReportApi, type ReportRangeInput } from "@/features/employee-reports/employee-report-api";
import { applyPdfAction, buildDraftReportPdf, loadAdminReportPdf, type ReportPdfAction } from "@/lib/reports/report-pdf-actions";
import type { EmployeeReportSummary } from "@/types/employee-report";
import { ReportRangeFields, draftError, initialReportDraft, type ReportRangeDraft } from "./report-range-fields";

/**
 * form     → choose period + notes
 * drafting → "Generate": admin-only draft (not stored, employee not notified)
 * drafted  → draft ready: preview / print / download, or send it now
 * sending  → "Generate & send": stored + push notification to the employee
 * sent     → sent report ready: preview / print / download the admin copy
 */
type Phase = "form" | "drafting" | "drafted" | "sending" | "sent";

type Pdf = { blob: Blob; filename: string };

export function EmployeeReportDialog({
  employee,
  open,
  onOpenChange
}: {
  employee: { id: string; firstName: string; lastName: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<ReportRangeDraft>(initialReportDraft);
  const [phase, setPhase] = useState<Phase>("form");
  const [report, setReport] = useState<EmployeeReportSummary | null>(null);
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const name = `${employee.firstName} ${employee.lastName}`;
  const busy = phase === "drafting" || phase === "sending";
  const error = draftError(draft);
  const input = (): ReportRangeInput => ({ from: draft.from, to: draft.to, remarks: draft.remarks.trim() || null });

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(initialReportDraft());
    setPhase("form");
    setReport(null);
    setPdf(null);
  }, [open]);

  /** Admin-only draft: nothing is saved and the employee is not notified. */
  const generate = async () => {
    if (error) return;
    setPhase("drafting");
    try {
      const built = await buildDraftReportPdf(employee.id, input());
      setPdf({ blob: built.blob, filename: built.filename });
      setPhase("drafted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not generate the report");
      setPhase("form");
    }
  };

  /** Stores the report and notifies the employee, then builds the admin copy. */
  const generateAndSend = async () => {
    if (error) return;
    const previous = phase;
    setPhase("sending");
    let created: EmployeeReportSummary | null = null;
    try {
      created = await employeeReportApi.create(employee.id, input());
      setReport(created);
      void qc.invalidateQueries({ queryKey: ["employee-reports", employee.id] });
      toast.success(created.deduplicated ? `${created.number} was already sent a moment ago` : `${created.number} sent to ${name}`);
      setPdf(null);
      const built = await loadAdminReportPdf(created.id);
      setPdf({ blob: built.blob, filename: built.filename });
      setPhase("sent");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the report");
      setPhase(created ? "sent" : previous === "drafted" ? "drafted" : "form");
    }
  };

  /** Uses the built PDF; rebuilds the sent copy if building failed after sending. */
  const act = async (action: ReportPdfAction) => {
    let current = pdf;
    if (!current && report) {
      try {
        const built = await loadAdminReportPdf(report.id);
        current = { blob: built.blob, filename: built.filename };
        setPdf(current);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not build the PDF");
        return;
      }
    }
    if (current) applyPdfAction(action, current.blob, current.filename);
  };

  const done = phase === "drafted" || phase === "sent";

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent
        className="max-w-lg"
        onInteractOutside={(e) => busy && e.preventDefault()}
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
      >
        <DialogTitle className="flex items-center gap-2">
          {phase === "sent" ? (
            <CheckCircle2 className="size-5 text-emerald-600" />
          ) : phase === "drafted" ? (
            <FileSearch className="size-5 text-amber-600" />
          ) : (
            <FileText className="size-5 text-blue-600" />
          )}
          {phase === "sent" ? "Report sent" : phase === "drafted" ? "Draft ready" : "Generate report"}
          <span className="font-normal text-slate-500">· {name}</span>
        </DialogTitle>
        <DialogDescription>
          {phase === "sent"
            ? `${report?.number} was sent. ${name} was notified and can download it in the app.`
            : phase === "drafted"
              ? `Only you can see this draft. It was not saved and ${name} was not notified.`
              : "Generate shows a draft only to you. You can then send it to the employee from the draft."}
        </DialogDescription>

        {!done ? (
          <form
            className="mt-5"
            onSubmit={(e) => {
              e.preventDefault();
              void generate();
            }}
          >
            <ReportRangeFields value={draft} onChange={setDraft} disabled={busy} />
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="outline" disabled={busy || !!error}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <FileSearch className="size-4" />}
                {phase === "drafting" ? "Generating…" : phase === "sending" ? "Sending…" : "Generate"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            {phase === "drafted" ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Draft · {draft.from} to {draft.to}. The PDF is marked “Draft · not sent”.
              </div>
            ) : null}
            <div className="grid grid-cols-3 gap-2">
              <ActionTile icon={<Eye className="size-5" />} label="Preview" onClick={() => void act("preview")} />
              <ActionTile icon={<Printer className="size-5" />} label="Print" onClick={() => void act("print")} />
              <ActionTile icon={<Download className="size-5" />} label="Download" onClick={() => void act("download")} />
            </div>
            <p className="text-xs text-slate-500">
              Your copy includes your private notes for the period. The employee&apos;s copy never does.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              {phase === "drafted" ? (
                <>
                  <Button variant="ghost" onClick={() => setPhase("form")}>
                    Change period
                  </Button>
                  <Button variant="outline" onClick={() => onOpenChange(false)}>
                    Close
                  </Button>
                  <Button onClick={() => void generateAndSend()}>
                    <Send className="size-4" />
                    Send to employee
                  </Button>
                </>
              ) : (
                <Button onClick={() => onOpenChange(false)}>Done</Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ActionTile({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 rounded-xl border bg-white px-3 py-4 text-sm font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
    >
      {icon}
      {label}
    </button>
  );
}
