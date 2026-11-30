"use client";

import { CalendarRange } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils/cn";
import { REPORT_PRESETS, presetRange, rangeDays, rangeError, type DateRange } from "@/lib/reports/report-range";

export const REMARKS_MAX = 2000;

export type ReportRangeDraft = DateRange & { remarks: string };

export function initialReportDraft(): ReportRangeDraft {
  return { ...presetRange("last-month"), remarks: "" };
}

export function draftError(d: ReportRangeDraft) {
  return rangeError(d) ?? (d.remarks.length > REMARKS_MAX ? `Notes must be ${REMARKS_MAX} characters or fewer.` : null);
}

/** Period presets, explicit from/to, and optional notes. Shared by the single and bulk dialogs. */
export function ReportRangeFields({
  value,
  onChange,
  disabled
}: {
  value: ReportRangeDraft;
  onChange: (next: ReportRangeDraft) => void;
  disabled?: boolean;
}) {
  const days = rangeDays(value);
  const error = rangeError(value);
  return (
    <div className="grid gap-4">
      <div>
        <Label>Period</Label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {REPORT_PRESETS.map((p) => {
            const r = presetRange(p.id);
            const active = r.from === value.from && r.to === value.to;
            return (
              <button
                key={p.id}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...value, ...r })}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition",
                  active ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="report-from" className="text-xs text-slate-500">
              From
            </Label>
            <Input
              id="report-from"
              type="date"
              value={value.from}
              disabled={disabled}
              max={value.to || undefined}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="report-to" className="text-xs text-slate-500">
              To
            </Label>
            <Input
              id="report-to"
              type="date"
              value={value.to}
              disabled={disabled}
              min={value.from || undefined}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
              required
            />
          </div>
        </div>
        <p className={cn("mt-1.5 flex items-center gap-1.5 text-xs", error ? "text-rose-600" : "text-slate-500")}>
          <CalendarRange className="size-3.5" />
          {error ?? `${days} day${days === 1 ? "" : "s"} · dates after today are left out automatically`}
        </p>
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <Label htmlFor="report-remarks">Notes (optional)</Label>
          <span className={cn("text-xs tabular-nums", value.remarks.length > REMARKS_MAX ? "text-rose-600" : "text-slate-400")}>
            {value.remarks.length}/{REMARKS_MAX}
          </span>
        </div>
        <Textarea
          id="report-remarks"
          className="mt-1.5"
          rows={4}
          disabled={disabled}
          value={value.remarks}
          placeholder="Shown to the employee as “Admin remarks” on the report."
          onChange={(e) => onChange({ ...value, remarks: e.target.value })}
        />
      </div>
    </div>
  );
}
