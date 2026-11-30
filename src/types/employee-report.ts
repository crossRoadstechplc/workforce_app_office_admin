/** Mirrors `EmployeeReportSnapshotV1` in workforce-backend/src/modules/employee-reports/snapshot.ts. */

export type WorksheetState = "PRESENT" | "LATE" | "MISSING_CHECKOUT" | "OPEN" | "LEAVE" | "HOLIDAY" | "OFF" | "ABSENT";

export type ReportWorksheetRow = {
  date: string;
  weekday: string;
  state: WorksheetState;
  scheduledIn: string | null;
  scheduledOut: string | null;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  leaveType: string | null;
  leaveFraction: number | null;
  /** v3: FULL / MORNING / AFTERNOON on leave days. */
  leaveSession?: string | null;
  /** v3: minutes checked in before the scheduled start. */
  earlyCheckinMinutes?: number;
  /** v2: employee's worksheet text for the day. */
  description?: string | null;
  /** v2: late reason. */
  lateReason?: string | null;
  note: string | null;
};

export type EmployeeReportSnapshot = {
  version: number;
  generatedAt: string;
  period: { from: string; to: string; days: number };
  organization: { name: string };
  createdBy: { name: string };
  remarks: string | null;
  employee: {
    code: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    initials: string;
    email: string | null;
    phone: string | null;
    jobTitle: string | null;
    status: string;
    department: string | null;
    office: string | null;
    officeTimezone: string | null;
    supervisor: string | null;
    hireDate: string;
    service: { years: number; months: number; label: string };
    schedule: { name: string; summary: string | null; lateGraceMinutes: number } | null;
  };
  attendance: {
    workingDays: number;
    presentDays: number;
    absentDays: number;
    lateDays: number;
    holidayDays: number;
    /** v3: FULL = 1, half session = 0.5. Older snapshots stored schedule-weighted fractions. */
    leaveDays: number;
    leaveFullDays?: number;
    leaveHalfDays?: number;
    missingCheckoutDays: number;
    /** v3: minutes before the scheduled start (sum). */
    earlyCheckinMinutes?: number;
    lateMinutes: number;
    earlyCheckoutMinutes: number;
    overtimeMinutes: number;
    workedMinutes: number;
    /** v2: full scheduled working day in minutes (work-day duration unit). */
    dayMinutes?: number;
    /** v2: scheduled work expected in the period, in weighted days. */
    expectedDays?: number;
    absentWeight?: number;
    /** v2: absent & late only, by schedule weight. v1: present / expected days. */
    attendanceRate: number | null;
    approvedLeaves: {
      type: string;
      from: string;
      to: string;
      days: number;
      daysInRange: number;
      reason: string;
      decisionReason: string | null;
    }[];
    corrections: { date: string; kind: "ADMIN_EDIT" | "REQUEST"; status: string; reason: string; adminNote: string | null }[];
  };
  leave: {
    annual: {
      hireDate: string;
      completedYears: number;
      currentYearGrant: number;
      carriedIn: number;
      entitledTotal: number;
      used: number;
      pending: number;
      expired: number;
      available: number;
      nextAnniversary: string;
    } | null;
    byType: { type: string; code: string; tracksBalance: boolean; takenInRange: number; takenThisYear: number }[];
    requestsInRange: { approved: number; pending: number; rejected: number; cancelled: number };
  };
  worksheet: ReportWorksheetRow[];
};

export type EmployeeReportSummary = {
  id: string;
  number: string;
  employeeId: string;
  employee: { id: string; employeeCode: string; firstName: string; lastName: string };
  periodStart: string;
  periodEnd: string;
  remarks: string | null;
  viewedAt: string | null;
  createdAt: string;
  createdBy: { name: string };
  deduplicated?: boolean;
};

export type EmployeeReportPrivateNote = { id: string; noteDate: string; title: string | null; description: string };

export type EmployeeReportDetail = EmployeeReportSummary & {
  /** True for an admin-only draft that was not stored or sent. */
  draft?: boolean;
  snapshot: EmployeeReportSnapshot;
  privateNotes?: EmployeeReportPrivateNote[];
};

export type EmployeeReportList = {
  items: EmployeeReportSummary[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
};

export type BulkReportResult =
  | { employeeId: string; ok: true; report: EmployeeReportSummary }
  | { employeeId: string; ok: false; error: { code: string; message: string } };
