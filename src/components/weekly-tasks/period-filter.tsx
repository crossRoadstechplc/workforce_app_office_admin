"use client";

import { addWeeks, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils/cn";
import { isoWeek, periodRange, toKey, todayKey, weeksOfYear, type Period } from "@/features/weekly-tasks/period";

/**
 * Week picker: ‹ [Week 51 · Dec 14 – 20, 2026 ▾] › plus "This week".
 * The dropdown lists the weeks of the selected week's year; the arrows cross into other years.
 */
export function PeriodFilter({
  value,
  onChange,
  className
}: {
  value: Period;
  onChange: (next: Period) => void;
  className?: string;
}) {
  const { from } = periodRange(value);
  const { year } = isoWeek(from);
  const today = isoWeek(todayKey());
  const atCurrent = from === periodRange({ anchor: todayKey() }).from;
  const shift = (delta: number) => onChange({ anchor: toKey(addWeeks(parseISO(from), delta)) });

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label className="mb-0">Week</Label>
      <div className="flex min-w-0 items-center gap-1.5">
        <Button type="button" size="sm" variant="outline" className="h-10 shrink-0 px-2.5" onClick={() => shift(-1)} aria-label="Previous week">
          <ChevronLeft className="size-4" />
        </Button>
        <Select
          aria-label="Week"
          className="min-w-0 flex-1 font-medium tabular-nums"
          value={from}
          onChange={(e) => onChange({ anchor: e.target.value })}
        >
          {weeksOfYear(year).map((w) => (
            <option key={w.weekStart} value={w.weekStart}>
              {w.label}
              {year === today.year && w.number === today.week ? "  (this week)" : ""}
            </option>
          ))}
        </Select>
        <Button type="button" size="sm" variant="outline" className="h-10 shrink-0 px-2.5" onClick={() => shift(1)} aria-label="Next week">
          <ChevronRight className="size-4" />
        </Button>
        {!atCurrent && (
          <Button type="button" size="sm" variant="ghost" className="h-10 shrink-0 px-2.5" onClick={() => onChange({ anchor: todayKey() })}>
            This week
          </Button>
        )}
      </div>
    </div>
  );
}
