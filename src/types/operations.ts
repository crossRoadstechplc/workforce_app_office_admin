import type { AnnualLeaveBalance, LeaveBalanceAllocation } from "@/types/leave-balance";

export type Person = {
  id?: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  department?: string | null;
  officeId?: string | null;
  office?: { id: string; name: string } | null;
};

export type Timesheet = {
  id: string;
  workDate: string;
  status: string;
  actualCheckIn?: string | null;
  actualCheckOut?: string | null;
  scheduledCheckIn?: string | null;
  scheduledCheckOut?: string | null;
  lateMinutes: number;
  workedMinutes: number;
  earlyCheckoutMinutes: number;
  overtimeMinutes: number;
  isMissingCheckout?: boolean;
  isOpen?: boolean;
  isLate?: boolean;
  checkOutSource?: "EMPLOYEE" | "SYSTEM" | "ADMIN" | null;
  employee: Person;
  office?: { id: string; name: string };
  lateReason?: { reasonType: string; reasonDescription?: string | null };
  worksheet?: { id: string; status: string; workDescription?: string } | null;
  locations?: Array<{
    type?: string;
    locationType?: string;
    source?: "GPS" | "DESKTOP" | "IOS" | string;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    distanceFromOfficeMeters?: number | null;
    isInsideRadius: boolean;
    photoUrl?: string | null;
  }>;
  corrections?: Array<{ id: string; reason: string; createdAt: string }>;
};

export type Worksheet = {
  id: string;
  workDate: string;
  workDescription: string;
  status: string;
  submittedAt: string;
  reviewedAt?: string | null;
  adminComment?: string | null;
  employee: Person;
  timesheet?: { id?: string; workedMinutes: number; status?: string; actualCheckIn?: string | null; actualCheckOut?: string | null };
};

export type HistoryList<T> = {
  items: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
};

export type LeaveDaySession = "FULL" | "MORNING" | "AFTERNOON";

export type LeaveRequestDay = {
  id?: string;
  date: string;
  session: LeaveDaySession;
  dayFraction: number | string;
};

export type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  numberOfDays: number | string;
  reason: string;
  status: string;
  requestedAt: string;
  employee: Person;
  leaveType: { id: string; name: string; code?: string; tracksBalance?: boolean };
  days?: LeaveRequestDay[];
  annualLeave?: AnnualLeaveBalance | null;
  allocations?: LeaveBalanceAllocation[];
  decisions?: Array<{ id: string; decision: string; decisionReason?: string | null; decidedAt: string; adminUser?: { email: string } }>;
};

export type LeaveRequestList = {
  items: LeaveRequest[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
  counts: { total: number; pending: number; approved: number; rejected: number; cancelled: number };
};

export type AttendanceCorrectnessRequestRow = {
  id: string;
  submissionId?: string;
  workDate: string;
  session?: LeaveDaySession;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  employeeNote?: string | null;
  adminNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  timesheetId?: string | null;
  employee: Person;
  timesheet?: {
    id: string;
    status: string;
    actualCheckIn?: string | null;
    actualCheckOut?: string | null;
    lateMinutes: number;
    workedMinutes: number;
    isLate: boolean;
    isMissingCheckout: boolean;
  } | null;
};

export type AttendanceCorrectnessSubmission = {
  submissionId: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "PARTIAL";
  employee: Person;
  employeeNote?: string | null;
  createdAt: string;
  dayCount: number;
  workDateFrom: string;
  workDateTo: string;
  days: AttendanceCorrectnessRequestRow[];
};

export type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  readAt?: string | null;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
};

export type Activity = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  reason?: string | null;
  createdAt: string;
  actor?: { email?: string } | null;
};

export type AttendanceDayRosterRow = {
  employee: Person;
  office?: { id: string; name: string } | null;
  attendanceState: string;
  correctnessStatus?: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | null;
  correctnessRequestId?: string | null;
  isWorkingDay: boolean;
  timesheet: {
    id: string;
    status: string;
    actualCheckIn?: string | null;
    actualCheckOut?: string | null;
    scheduledCheckOut?: string | null;
    lateMinutes: number;
    workedMinutes: number;
    isOpen: boolean;
    isLate: boolean;
    isMissingCheckout: boolean;
    checkOutSource?: "EMPLOYEE" | "SYSTEM" | "ADMIN" | null;
    lateReason?: { reasonType: string; reasonDescription?: string | null } | null;
    checkInPhotoUrl?: string | null;
    checkOutPhotoUrl?: string | null;
  } | null;
  leave: {
    id: string;
    status?: string;
    label?: string;
    startDate: string;
    endDate: string;
    leaveType?: { id: string; name: string } | null;
    daySession?: LeaveDaySession;
  } | null;
  holiday?: {
    id: string;
    kenatKey?: string | null;
    nameEn: string;
    nameAm?: string | null;
    label?: string;
  } | null;
  worksheet: { id: string; status: string } | null;
};

export type AttendanceDayRoster = {
  date: string;
  items: AttendanceDayRosterRow[];
  counts: {
    totalEmployees: number;
    checkedIn: number;
    checkedOut: number;
    late: number;
    onLeave: number;
    onHoliday?: number;
    notCheckedIn: number;
    correctnessPending: number;
    worksheetsSubmitted: number;
    nonWorkingDay: number;
  };
};

export type AttendanceMonthSummaryRow = {
  employee: Person;
  office?: { id: string; name: string } | null;
  workingDays: number;
  presentDays: number;
  leaveDays: number;
  holidayDays?: number;
  lateDays: number;
  missingCheckInDays: number;
  missingCheckOutDays: number;
  employeeCheckoutDays: number;
  systemCheckoutDays: number;
  /** YYYY-MM-DD; days before it are not counted. */
  employmentStartDate?: string;
  /** e.g. "Started Nov 03, 2026; days before not counted". */
  remarks?: string | null;
};

export type AttendanceMonthSummary = {
  year: number;
  month: number;
  from: string;
  to: string;
  items: AttendanceMonthSummaryRow[];
  counts: {
    totalEmployees: number;
    employeesMissingCheckIn: number;
    employeesMissingCheckOut: number;
    totalMissingCheckInDays: number;
    totalMissingCheckOutDays: number;
    totalEmployeeCheckouts: number;
    totalSystemCheckouts: number;
    totalHolidayDays?: number;
  };
};

export type AttendanceRangeSummary = {
  from: string;
  to: string;
  items: AttendanceMonthSummaryRow[];
  counts: {
    totalEmployees: number;
    employeesMissingCheckIn: number;
    employeesMissingCheckOut: number;
    totalMissingCheckInDays: number;
    totalMissingCheckOutDays: number;
    totalEmployeeCheckouts: number;
    totalSystemCheckouts: number;
    totalHolidayDays?: number;
  };
};

export type CatalogHoliday = {
  key: string;
  nameAm: string;
  nameEn: string;
  description: string | null;
  tags: string[];
  movable: boolean;
  ethiopian: { year: number; month: number; day: number };
  gregorian: { year: number; month: number; day: number };
  gregorianDate: string;
  applied: boolean;
  assignedEmployees: number;
  holidayId: string | null;
  source?: "KENAT" | "CUSTOM" | string;
  autoApply?: boolean;
  autoAppliedAt?: string | Date | null;
  linkedKenatKey?: string | null;
};

export type HolidayCatalogResponse = {
  year: number;
  items: CatalogHoliday[];
};

export type HolidayDetail = CatalogHoliday & {
  holiday: {
    id: string;
    kenatKey: string | null;
    nameEn: string;
    nameAm: string | null;
    description: string | null;
    tags: string[];
    gregorianDate: string;
    ethiopian: { year: number; month: number; day: number } | null;
    source: string;
    autoApply?: boolean;
    autoNotify?: boolean;
    autoMessage?: string | null;
    autoAppliedAt?: string | Date | null;
    linkedKenatKey?: string | null;
  } | null;
  applications: Array<{
    id: string;
    allOffices: boolean;
    allEmployees: boolean;
    notifyEmployees: boolean;
    message: string | null;
    assignmentCount: number;
    notifiedCount: number;
    appliedAt: string;
    appliedBy: { id: string; email: string };
  }>;
};

export type HolidayApplyResult = {
  holiday: {
    id: string;
    kenatKey: string | null;
    nameEn: string;
    nameAm: string | null;
    description: string | null;
    tags: string[];
    gregorianDate: string;
    ethiopian: { year: number; month: number; day: number } | null;
    source: string;
    autoApply?: boolean;
  };
  application: {
    id: string;
    assignmentCount: number;
    notifiedCount: number;
    skippedAlreadyAssigned: number;
    alreadyCheckedIn: number;
    totalTargeted: number;
  };
  catalog: CatalogHoliday;
};

export type HolidayCustomCreateResult = {
  holidays: HolidayApplyResult["holiday"][];
  applications: HolidayApplyResult["application"][];
};

export type HolidayAutoApplyResult = {
  holiday: HolidayApplyResult["holiday"];
  appliedNow: HolidayApplyResult["application"] | null;
};

export type LeaveDayRosterRow = {
  employee: Person;
  office?: { id: string; name: string } | null;
  leaveState: string;
  leave: {
    id: string;
    status: string;
    startDate: string;
    endDate: string;
    numberOfDays: number | string;
    reason: string;
    leaveType: { id: string; name: string };
    daySession?: LeaveDaySession;
    dayFraction?: number | string | null;
  } | null;
};

export type LeaveDayRoster = {
  date: string;
  items: LeaveDayRosterRow[];
  counts: { totalEmployees: number; onLeave: number; pending: number; none: number; rejected: number; cancelled: number };
};

export type WorksheetDayRosterRow = {
  employee: Person;
  office?: { id: string; name: string } | null;
  worksheetState: string;
  worksheet: { id: string; status: string; workDescription: string; submittedAt: string } | null;
  timesheet: {
    id: string;
    workedMinutes: number;
    status: string;
    actualCheckIn?: string | null;
    actualCheckOut?: string | null;
  } | null;
};

export type WorksheetDayRoster = {
  date: string;
  items: WorksheetDayRosterRow[];
  counts: { totalEmployees: number; submitted: number; reviewed: number; missing: number };
};
