"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, Clock, Loader2, RotateCcw, Send, Users, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "@/lib/api/api-client";
import { BULK_REPORT_CHUNK, employeeReportApi } from "@/features/employee-reports/employee-report-api";
import { runBulkQueue } from "@/lib/reports/run-bulk-queue";
import { cn } from "@/lib/utils/cn";
import { ReportRangeFields, draftError, initialReportDraft, type ReportRangeDraft } from "./report-range-fields";

export type BulkReportEmployee = { id: string; name: string; code?: string };

type RowStatus = "queued" | "sending" | "sent" | "failed";
type Row = { status: RowStatus; error?: string; reportId?: string; number?: string };
type Phase = "setup" | "sending" | "summary";

/**
 * One request of 10 employees at a time: the server handles a single small batch at once, so bulk
 * sending never crowds out normal traffic. No PDFs are built here (bulk is send-only).
 */
const CONCURRENCY = 1;

const isRetryable = (e: unknown) => (e instanceof ApiError ? e.status === 429 || e.status >= 502 : e instanceof TypeError);

/**
 * Bulk report sending for a selection of employees. Every employee gets their own report and push
 * notification; progress is tracked per employee and failures can be retried.
 */
export function BulkEmployeeReportDialog({
  open,
  onOpenChange,
  employees,
  onRemove,
  onFinished
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: BulkReportEmployee[];
  onRemove: (id: string) => void;
  /** Called after a run with the ids that received a report. */
  onFinished?: (sentIds: string[]) => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<ReportRangeDraft>(initialReportDraft);
  const [phase, setPhase] = useState<Phase>("setup");
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [listOpen, setListOpen] = useState(false);
  const cancelled = useRef(false);
  // Mirror of `rows` so the async run can read the settled result without waiting for a render.
  const rowsRef = useRef<Record<string, Row>>({});
  // Employees for the current run: frozen so removing selection mid-run cannot shift progress.
  const [runList, setRunList] = useState<BulkReportEmployee[]>([]);

  const busy = phase === "sending";
  const error = draftError(draft);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(initialReportDraft());
    setPhase("setup");
    rowsRef.current = {};
    setRows({});
    setRunList([]);
    setListOpen(false);
  }, [open]);

  const counts = useMemo(() => {
    const values = runList.map((e) => rows[e.id]?.status ?? "queued");
    return {
      sent: values.filter((s) => s === "sent").length,
      failed: values.filter((s) => s === "failed").length,
      processed: values.filter((s) => s === "sent" || s === "failed").length
    };
  }, [rows, runList]);

  const commit = (next: Record<string, Row>) => {
    rowsRef.current = next;
    setRows(next);
  };
  const patch = (id: string, row: Row) => commit({ ...rowsRef.current, [id]: row });

  const run = async (targets: BulkReportEmployee[]) => {
    cancelled.current = false;
    setRunList((list) => (list.length ? list : targets));
    const queued = { ...rowsRef.current };
    for (const t of targets) queued[t.id] = { status: "queued" };
    commit(queued);
    setPhase("sending");
    const input = { from: draft.from, to: draft.to, remarks: draft.remarks.trim() || null };

    await runBulkQueue(
      targets.map((t) => t.id),
      {
        chunkSize: BULK_REPORT_CHUNK,
        concurrency: CONCURRENCY,
        isCancelled: () => cancelled.current,
        shouldRetry: isRetryable,
        onStart: (ids) => ids.forEach((id) => patch(id, { status: "sending" })),
        run: async (ids) => {
          const results = await employeeReportApi.createMany(ids, input);
          const byId = new Map(results.map((r) => [r.employeeId, r]));
          return ids.map((id) => {
            const r = byId.get(id);
            if (!r) return { ok: false as const, error: "No result returned" };
            return r.ok ? { ok: true as const, value: r.report } : { ok: false as const, error: r.error.message };
          });
        },
        onResult: (id, outcome) =>
          patch(
            id,
            outcome.ok
              ? { status: "sent", reportId: outcome.value.id, number: outcome.value.number }
              : { status: "failed", error: outcome.error }
          )
      }
    );

    // Anything still queued was skipped by Stop.
    const settled = { ...rowsRef.current };
    for (const t of targets) {
      const st = settled[t.id]?.status;
      if (st === "queued" || st === "sending") settled[t.id] = { status: "failed", error: "Stopped before sending" };
    }
    commit(settled);
    void qc.invalidateQueries({ queryKey: ["employee-reports"] });
  };

  const finish = (latest: Record<string, Row>) => {
    const sent = Object.entries(latest)
      .filter(([, r]) => r.status === "sent")
      .map(([id]) => id);
    onFinished?.(sent);
    setPhase("summary");
  };

  const start = async (targets: BulkReportEmployee[]) => {
    await run(targets);
    const latest = rowsRef.current;
    const sentCount = Object.values(latest).filter((r) => r.status === "sent").length;
    finish(latest);
    const failed = Object.values(latest).filter((r) => r.status === "failed").length;
    if (failed) toast.warning(`${sentCount} sent, ${failed} failed`);
    else toast.success(`${sentCount} report${sentCount === 1 ? "" : "s"} sent`);
  };

  const failedTargets = runList.filter((e) => rows[e.id]?.status === "failed");
  const list = phase === "setup" ? employees : runList;
  const pct = runList.length ? Math.round((counts.processed / runList.length) * 100) : 0;

  const requestClose = (next: boolean) => {
    if (next) return onOpenChange(true);
    if (busy && !window.confirm("Stop sending? Reports already sent stay sent.")) return;
    cancelled.current = true;
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={requestClose}>
      <DialogContent className="max-w-2xl" onInteractOutside={(e) => busy && e.preventDefault()}>
        <DialogTitle className="flex items-center gap-2">
          {phase === "summary" ? (
            counts.failed ? <XCircle className="size-5 text-amber-600" /> : <CheckCircle2 className="size-5 text-emerald-600" />
          ) : busy ? (
            <Loader2 className="size-5 animate-spin text-blue-600" />
          ) : (
            <Users className="size-5 text-blue-600" />
          )}
          {phase === "setup"
            ? `Generate & send to ${employees.length} employee${employees.length === 1 ? "" : "s"}`
            : phase === "summary"
              ? "Bulk send finished"
              : "Sending reports"}
        </DialogTitle>
        <DialogDescription>
          {phase === "setup"
            ? "Each employee gets their own report for the same period and a notification in the app. Reports are sent directly; no PDFs are opened here."
            : phase === "summary"
              ? `${counts.sent} sent${counts.failed ? ` · ${counts.failed} failed` : ""}. Employees can download their report in the app.`
              : `Sending ${counts.processed} / ${runList.length}`}
        </DialogDescription>

        {phase === "setup" ? (
          <div className="mt-5 space-y-5">
            <ReportRangeFields value={draft} onChange={setDraft} />
          </div>
        ) : (
          <div className="mt-5 space-y-2">
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className={cn("h-full rounded-full transition-[width] duration-300", counts.failed ? "bg-amber-500" : "bg-blue-600")}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex gap-4 text-xs text-slate-500">
              <span className="text-emerald-700">{counts.sent} sent</span>
              {counts.failed ? <span className="text-rose-600">{counts.failed} failed</span> : null}
              <span>{runList.length - counts.processed} remaining</span>
            </div>
          </div>
        )}

        <div className="mt-4 rounded-xl border">
          <button
            type="button"
            onClick={() => setListOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium text-slate-700"
            aria-expanded={listOpen || phase !== "setup"}
          >
            {phase === "setup" ? `Selected employees (${employees.length})` : "Progress by employee"}
            <ChevronDown className={cn("size-4 transition-transform", (listOpen || phase !== "setup") && "rotate-180")} />
          </button>
          {listOpen || phase !== "setup" ? (
            <ul className="max-h-64 divide-y overflow-y-auto border-t text-sm">
              {list.map((e) => {
                const row = rows[e.id];
                return (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2">
                    <RowIcon status={phase === "setup" ? undefined : row?.status ?? "queued"} />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium text-slate-900">{e.name}</span>
                      {e.code ? <span className="text-slate-400"> · {e.code}</span> : null}
                    </span>
                    {row?.status === "sent" ? <span className="text-xs text-slate-500">{row.number}</span> : null}
                    {row?.status === "failed" ? <span className="max-w-[50%] truncate text-xs text-rose-600" title={row.error}>{row.error}</span> : null}
                    {phase === "setup" ? (
                      <button
                        type="button"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Remove ${e.name}`}
                        onClick={() => onRemove(e.id)}
                      >
                        <X className="size-4" />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          {phase === "setup" ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={!!error || employees.length === 0} onClick={() => void start(employees)}>
                <Send className="size-4" />
                Generate &amp; send to {employees.length}
              </Button>
            </>
          ) : busy ? (
            <Button
              variant="outline"
              onClick={() => {
                cancelled.current = true;
              }}
            >
              Stop after current batch
            </Button>
          ) : (
            <>
              {failedTargets.length ? (
                <Button variant="outline" onClick={() => void start(failedTargets)}>
                  <RotateCcw className="size-4" />
                  Retry failed ({failedTargets.length})
                </Button>
              ) : null}
              <Button onClick={() => onOpenChange(false)}>Close</Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RowIcon({ status }: { status?: RowStatus }) {
  if (!status) return <span className="size-2 rounded-full bg-slate-300" />;
  if (status === "sent") return <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />;
  if (status === "failed") return <XCircle className="size-4 shrink-0 text-rose-600" />;
  if (status === "sending") return <Loader2 className="size-4 shrink-0 animate-spin text-blue-600" />;
  return <Clock className="size-4 shrink-0 text-slate-300" />;
}
