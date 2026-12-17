import { ArrowDown, ArrowUp, Ban, CheckCircle2, CircleDashed, CircleDot, Clock3, Minus } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/features/weekly-tasks/period";
import type { WeeklyTaskLogAction, WeeklyTaskPriority, WeeklyTaskStatus } from "@/types/weekly-tasks";

const pill = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset";

const statusStyle: Record<WeeklyTaskStatus, { cls: string; Icon: typeof CheckCircle2 }> = {
  PLANNED: { cls: "bg-amber-50 text-amber-800 ring-amber-600/25", Icon: CircleDashed },
  IN_PROGRESS: { cls: "bg-blue-50 text-blue-700 ring-blue-600/20", Icon: CircleDot },
  DONE: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", Icon: CheckCircle2 },
  BLOCKED: { cls: "bg-red-50 text-red-700 ring-red-600/20", Icon: Ban }
};

export function TaskStatusBadge({ status }: { status: WeeklyTaskStatus }) {
  const { cls, Icon } = statusStyle[status];
  return (
    <span className={cn(pill, cls)}>
      <Icon className="size-3" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

const priorityStyle: Record<WeeklyTaskPriority, { cls: string; Icon: typeof ArrowUp }> = {
  HIGH: { cls: "text-red-700", Icon: ArrowUp },
  MEDIUM: { cls: "text-slate-600", Icon: Minus },
  LOW: { cls: "text-slate-400", Icon: ArrowDown }
};

export function TaskPriority({ priority }: { priority: WeeklyTaskPriority }) {
  const { cls, Icon } = priorityStyle[priority];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", cls)}>
      <Icon className="size-3.5" aria-hidden />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function LateBadge() {
  return (
    <span className={cn(pill, "bg-orange-50 text-orange-700 ring-orange-600/20")} title="Added after the week ended">
      <Clock3 className="size-3" aria-hidden />
      Late
    </span>
  );
}

const actionStyle: Record<WeeklyTaskLogAction, string> = {
  CREATED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  UPDATED: "bg-blue-50 text-blue-700 ring-blue-600/20",
  DELETED: "bg-red-50 text-red-700 ring-red-600/20",
  RESTORED: "bg-violet-50 text-violet-700 ring-violet-600/20"
};

const actionLabel: Record<WeeklyTaskLogAction, string> = {
  CREATED: "Added",
  UPDATED: "Edited",
  DELETED: "Deleted",
  RESTORED: "Restored"
};

export function LogActionBadge({ action }: { action: WeeklyTaskLogAction }) {
  return <span className={cn(pill, actionStyle[action])}>{actionLabel[action]}</span>;
}

/** Completion bar for table cells; the number is always shown next to it. */
export function CompletionBar({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="flex min-w-[7rem] items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${v}%` }} />
      </div>
      <span className="w-9 text-right text-xs font-semibold tabular-nums text-slate-700">{v}%</span>
    </div>
  );
}
