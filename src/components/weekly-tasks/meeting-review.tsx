"use client";

import { useState } from "react";
import { format } from "date-fns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChartPie, Lock, MessageSquareText, Pencil, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { weekLabel } from "@/features/weekly-tasks/period";
import { weeklyTaskApi } from "@/features/weekly-tasks/weekly-task-api";
import { cn } from "@/lib/utils/cn";
import type { WeeklyMeetingStatus, WeeklyTaskReview } from "@/types/weekly-tasks";

export const MEETING_LABEL: Record<WeeklyMeetingStatus, string> = {
  DONE: "Done",
  PARTIAL: "Partial",
  NOT_DONE: "Not done"
};

const pill = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset";

const meetingStyle: Record<WeeklyMeetingStatus, { cls: string; Icon: typeof CheckCircle2 }> = {
  DONE: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", Icon: CheckCircle2 },
  PARTIAL: { cls: "bg-amber-50 text-amber-800 ring-amber-600/25", Icon: ChartPie },
  NOT_DONE: { cls: "bg-red-50 text-red-700 ring-red-600/20", Icon: XCircle }
};

export function MeetingBadge({ status }: { status: WeeklyMeetingStatus | null }) {
  if (!status) return <span className={cn(pill, "bg-slate-50 text-slate-500 ring-slate-300/60")}>Not reviewed</span>;
  const { cls, Icon } = meetingStyle[status];
  return (
    <span className={cn(pill, cls)}>
      <Icon className="size-3" aria-hidden />
      {MEETING_LABEL[status]}
    </span>
  );
}

/** Table cell: one badge for a single week, otherwise counts per outcome. */
export function MeetingCounts({ meeting }: { meeting: Record<WeeklyMeetingStatus, number> }) {
  const entries = (Object.keys(MEETING_LABEL) as WeeklyMeetingStatus[]).filter((s) => meeting[s] > 0);
  const total = entries.reduce((n, s) => n + meeting[s], 0);
  if (total === 0) return <MeetingBadge status={null} />;
  if (total === 1) return <MeetingBadge status={entries[0]} />;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {entries.map((s) => {
        const { cls, Icon } = meetingStyle[s];
        return (
          <span key={s} className={cn(pill, cls)} title={`${meeting[s]} week(s) ${MEETING_LABEL[s].toLowerCase()}`}>
            <Icon className="size-3" aria-hidden />
            {meeting[s]}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Meeting outcome for one employee's week: status, the general note the employee sees,
 * and the private note only reviewers see. Edit opens the review dialog.
 */
export function MeetingReviewPanel({
  employee,
  weekStart,
  review,
  compact = false
}: {
  employee: { id: string; name: string };
  weekStart: string;
  review: WeeklyTaskReview | null;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={cn(
        "rounded-lg border border-slate-200 bg-slate-50/60 p-3 print:border-slate-300 print:bg-white",
        compact && "p-2.5"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Meeting</span>
          <MeetingBadge status={review?.status ?? null} />
        </div>
        <Button variant="ghost" size="sm" className="print:hidden" onClick={() => setOpen(true)}>
          <Pencil className="size-3.5" />
          {review ? "Edit review" : "Review week"}
        </Button>
      </div>
      {review && (
        <div className="mt-2 space-y-1.5 text-sm">
          {review.generalNote && (
            <p className="flex gap-2 text-slate-700">
              <MessageSquareText className="mt-0.5 size-4 shrink-0 text-slate-400" aria-label="General note" />
              <span className="whitespace-pre-line">{review.generalNote}</span>
            </p>
          )}
          {review.privateNote && (
            <p className="flex gap-2 text-slate-700 print:hidden">
              <Lock className="mt-0.5 size-4 shrink-0 text-amber-500" aria-label="Private note" />
              <span className="whitespace-pre-line">{review.privateNote}</span>
            </p>
          )}
          <p className="text-xs text-slate-500">
            {review.reviewedBy.name} · {format(new Date(review.updatedAt), "MMM d, yyyy HH:mm")}
          </p>
        </div>
      )}
      <MeetingReviewDialog
        open={open}
        onOpenChange={setOpen}
        employee={employee}
        weekStart={weekStart}
        review={review}
      />
    </div>
  );
}

export function MeetingReviewDialog({
  open,
  onOpenChange,
  employee,
  weekStart,
  review
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: { id: string; name: string };
  weekStart: string;
  review: WeeklyTaskReview | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        {open && (
          <ReviewForm
            key={`${employee.id}-${weekStart}`}
            employee={employee}
            weekStart={weekStart}
            review={review}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ReviewForm({
  employee,
  weekStart,
  review,
  onDone
}: {
  employee: { id: string; name: string };
  weekStart: string;
  review: WeeklyTaskReview | null;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<WeeklyMeetingStatus | null>(review?.status ?? null);
  const [generalNote, setGeneralNote] = useState(review?.generalNote ?? "");
  const [privateNote, setPrivateNote] = useState(review?.privateNote ?? "");

  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("weekly-tasks") });

  const save = useMutation({
    mutationFn: () => weeklyTaskApi.saveReview(employee.id, { weekStart, status: status!, generalNote, privateNote }),
    onSuccess: async () => {
      await refresh();
      toast.success("Meeting review saved");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message)
  });

  const clear = useMutation({
    mutationFn: () => weeklyTaskApi.clearReview(employee.id, weekStart),
    onSuccess: async () => {
      await refresh();
      toast.success("Meeting review cleared");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message)
  });

  const busy = save.isPending || clear.isPending;

  return (
    <>
      <DialogTitle>Meeting review</DialogTitle>
      <DialogDescription>
        {employee.name} · {weekLabel(weekStart)}
      </DialogDescription>
      <div className="mt-4 space-y-4">
        <div>
          <Label>Outcome</Label>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Meeting outcome">
            {(Object.keys(MEETING_LABEL) as WeeklyMeetingStatus[]).map((s) => {
              const { Icon } = meetingStyle[s];
              const active = status === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setStatus(s)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition",
                    active ? cn(meetingStyle[s].cls, "ring-2") : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {MEETING_LABEL[s]}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <Label htmlFor="review-general">General note</Label>
          <Textarea
            id="review-general"
            value={generalNote}
            maxLength={4000}
            onChange={(e) => setGeneralNote(e.target.value)}
            placeholder="Feedback and agreed next steps. The employee sees this."
            className="min-h-20"
          />
        </div>
        <div>
          <Label htmlFor="review-private" className="flex items-center gap-1.5">
            <Lock className="size-3.5 text-amber-500" aria-hidden />
            Private note
          </Label>
          <Textarea
            id="review-private"
            value={privateNote}
            maxLength={4000}
            onChange={(e) => setPrivateNote(e.target.value)}
            placeholder="Only admins and the direct supervisor can see this."
            className="min-h-20"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {review ? (
            <Button variant="ghost" className="text-red-600" disabled={busy} onClick={() => clear.mutate()}>
              Clear review
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy} onClick={onDone}>
              Cancel
            </Button>
            <Button disabled={!status || busy} onClick={() => save.mutate()}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
