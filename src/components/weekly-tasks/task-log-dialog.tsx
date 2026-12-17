"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PeriodFilter } from "@/components/weekly-tasks/period-filter";
import { TaskLogTimeline } from "@/components/weekly-tasks/task-log-timeline";
import { periodRange, type Period } from "@/features/weekly-tasks/period";

/** Log dialog opened from the employee table. Starts on the page's period and can be re-ranged in place. */
export function TaskLogDialog({
  employee,
  period,
  onOpenChange
}: {
  employee: { id: string; name: string; code?: string } | null;
  period: Period;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={Boolean(employee)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        {employee && <TaskLogDialogBody key={employee.id} employee={employee} initialPeriod={period} />}
      </DialogContent>
    </Dialog>
  );
}

function TaskLogDialogBody({
  employee,
  initialPeriod
}: {
  employee: { id: string; name: string; code?: string };
  initialPeriod: Period;
}) {
  const [period, setPeriod] = useState(initialPeriod);
  const { from, to } = periodRange(period);
  return (
    <>
      <DialogTitle>Activity log</DialogTitle>
      <DialogDescription>
        {employee.name}
        {employee.code ? ` · ${employee.code}` : ""} — every task added, edited, deleted or restored, with time.
      </DialogDescription>
      <div className="mt-4 space-y-4">
        <PeriodFilter value={period} onChange={setPeriod} />
        {from <= to && <TaskLogTimeline employeeId={employee.id} from={from} to={to} />}
      </div>
    </>
  );
}
