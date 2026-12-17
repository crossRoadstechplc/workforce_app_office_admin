export type WeeklyTaskStatus = "PLANNED" | "IN_PROGRESS" | "DONE" | "BLOCKED";
export type WeeklyTaskPriority = "LOW" | "MEDIUM" | "HIGH";
export type WeeklyTaskLogAction = "CREATED" | "UPDATED" | "DELETED" | "RESTORED";
export type WeeklyMeetingStatus = "DONE" | "PARTIAL" | "NOT_DONE";
export type MeetingFilter = WeeklyMeetingStatus | "PENDING";

/** Weekly meeting outcome for one employee's week (direct supervisor or admin). */
export type WeeklyTaskReview = {
  id: string;
  employeeId: string;
  weekStart: string;
  status: WeeklyMeetingStatus;
  /** Shown to the employee. */
  generalNote: string | null;
  /** Reviewers only (admins + the direct supervisor). */
  privateNote?: string | null;
  reviewedBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
};

export type WeeklyTaskReviewInput = {
  weekStart: string;
  status: WeeklyMeetingStatus;
  generalNote: string;
  privateNote: string;
};

export type WeeklyTask = {
  id: string;
  employeeId: string;
  /** Set for sub-tasks. */
  parentId: string | null;
  weekStart: string;
  title: string;
  description: string;
  category: string | null;
  /** Free text, e.g. "Lead: Samuel · Fikadu, Dawit". */
  assignees: string | null;
  sortOrder: number;
  status: WeeklyTaskStatus;
  priority: WeeklyTaskPriority;
  plannedHours: number | null;
  actualHours: number | null;
  remarks: string | null;
  isLateEntry: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type WeeklyTaskSummary = {
  total: number;
  byStatus: Record<WeeklyTaskStatus, number>;
  subtasks: { total: number; done: number };
  plannedHours: number;
  actualHours: number;
  lateEntries: number;
  completionRate: number;
};

export type WeeklyTaskEmployee = {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  jobTitle: string | null;
  status: string;
  office: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
};

export type WeeklyTaskEmployeeRow = {
  employee: WeeklyTaskEmployee;
  stats: WeeklyTaskSummary & { deleted: number };
  /** Meeting reviews in the period by outcome (week view: at most one). */
  meeting: Record<WeeklyMeetingStatus, number>;
  lastActivityAt: string | null;
};

export type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export type WeeklyTaskOverview = {
  range: { from: string; to: string };
  employees: { total: number; reporting: number; missing: number };
  totals: WeeklyTaskSummary & { deleted: number };
  meetings: Record<WeeklyMeetingStatus, number>;
  weeks: Array<Record<WeeklyTaskStatus, number> & { weekStart: string; weekNumber: number; total: number }>;
  offices: Array<{
    officeId: string | null;
    officeName: string;
    employees: number;
    total: number;
    done: number;
    completionRate: number;
  }>;
};

export type WeeklyTaskFieldChange = { from: unknown; to: unknown };

export type WeeklyTaskLog = {
  id: string;
  taskId: string;
  employeeId: string;
  action: WeeklyTaskLogAction;
  changes: Record<string, WeeklyTaskFieldChange> | null;
  taskTitle: string;
  isSubtask: boolean;
  parentTitle: string | null;
  weekStart: string | null;
  snapshot: Partial<WeeklyTask>;
  actor: { id: string; email: string } | null;
  createdAt: string;
};

/** A task with its checklist: sub-tasks, each with its own sub-tasks (three levels at most). */
export type WeeklyTaskWithSubtasks = WeeklyTask & { subtasks: WeeklyTaskWithSubtasks[] };

export type WeeklyTeamSheet = {
  range: { from: string; to: string };
  truncated: boolean;
  employees: Array<{ employee: WeeklyTaskEmployee; tasks: WeeklyTaskWithSubtasks[]; reviews: WeeklyTaskReview[] }>;
};

/** "supervisors": only employees with active direct reports. */
export type EmployeeRoleFilter = "all" | "supervisors";
