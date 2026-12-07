"use client";

import type { ReactNode } from "react";
import {
  employeeName,
  formatCheckoutDateTime,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatLateMinutes,
  formatLeaveDays,
  minutesToHours
} from "@/lib/utils/format";
import type { AttendanceDayRosterRow, AttendanceMonthSummaryRow, Timesheet } from "@/types/operations";
import { useCleanPrintTitle } from "@/components/performance/evaluation-print-report";

export type AttendancePrintMode = "day" | "month" | "range";

function checkOutSourceLabel(source?: Timesheet["checkOutSource"]) {
  if (source === "EMPLOYEE") return "Employee";
  if (source === "SYSTEM") return "System";
  if (source === "ADMIN") return "Admin";
  return "";
}

function statusLabel(state: string, row: AttendanceDayRosterRow) {
  if (state === "ON_LEAVE") {
    const parts = [row.leave?.label ?? "Approved leave"];
    if (row.leave?.leaveType?.name) parts.push(row.leave.leaveType.name);
    return parts.join(" · ");
  }
  if (state === "PUBLIC_HOLIDAY") return row.holiday?.label ?? row.holiday?.nameEn ?? "Holiday";
  if (state === "NOT_CHECKED_IN") return "Missing check-in";
  return state.replaceAll("_", " ");
}

function periodLabel(mode: AttendancePrintMode, period: string) {
  if (mode === "day") return `Date: ${period}`;
  return `Period: ${period}`;
}

type PrintColumn<Row> = {
  key: string;
  label: string;
  num?: boolean;
  /** Extra class for the cells, e.g. a width. */
  className?: string;
  /** Only offered when the viewer can see multiple offices. */
  officeOnly?: boolean;
  render: (row: Row) => ReactNode;
};

const DAY_COLUMNS: PrintColumn<AttendanceDayRosterRow>[] = [
  { key: "employee", label: "Employee", className: "col-name", render: (row) => employeeName(row.employee) },
  { key: "code", label: "Code", render: (row) => row.employee.employeeCode },
  { key: "office", label: "Office", officeOnly: true, render: (row) => row.office?.name ?? "" },
  {
    key: "checkIn",
    label: "Check in",
    render: (row) => (row.timesheet?.actualCheckIn ? formatDateTime(row.timesheet.actualCheckIn) : "Not checked in")
  },
  {
    key: "checkOut",
    label: "Checkout",
    render: (row) => (row.timesheet?.actualCheckOut ? formatCheckoutDateTime(row.timesheet) : "")
  },
  {
    key: "checkOutBy",
    label: "Checkout by",
    render: (row) => (row.timesheet?.actualCheckOut ? checkOutSourceLabel(row.timesheet.checkOutSource) : "")
  },
  { key: "late", label: "Late", num: true, render: (row) => (row.timesheet ? formatLateMinutes(row.timesheet.lateMinutes) : "") },
  { key: "worked", label: "Worked", num: true, render: (row) => (row.timesheet ? minutesToHours(row.timesheet.workedMinutes) : "") },
  { key: "status", label: "Status", render: (row) => statusLabel(row.attendanceState, row) }
];

const PERIOD_COLUMNS: PrintColumn<AttendanceMonthSummaryRow>[] = [
  { key: "employee", label: "Employee", className: "col-name", render: (row) => employeeName(row.employee) },
  { key: "code", label: "Code", render: (row) => row.employee.employeeCode },
  { key: "office", label: "Office", officeOnly: true, render: (row) => row.office?.name ?? "" },
  // Every count here is in days (a Saturday half day = 0.5); the headers say so.
  { key: "workingDays", label: "Working days", num: true, render: (row) => formatLeaveDays(row.workingDays) },
  { key: "present", label: "Present (days)", num: true, render: (row) => formatLeaveDays(row.presentDays) },
  { key: "leave", label: "Leave (days)", num: true, render: (row) => formatLeaveDays(row.leaveDays) },
  { key: "holiday", label: "Holiday (days)", num: true, render: (row) => formatLeaveDays(row.holidayDays ?? 0) },
  { key: "late", label: "Late (days)", num: true, render: (row) => row.lateDays },
  { key: "noCheckIn", label: "No check-in (days)", num: true, render: (row) => formatLeaveDays(row.missingCheckInDays) },
  { key: "employeeCheckout", label: "Employee checkout (days)", num: true, render: (row) => row.employeeCheckoutDays },
  { key: "systemCheckout", label: "System checkout (days)", num: true, render: (row) => row.systemCheckoutDays },
  { key: "remarks", label: "Remarks", className: "col-remarks", render: (row) => row.remarks ?? "" }
];

/** Columns the user can toggle in the print dialog, for the given mode. */
export function attendancePrintColumnOptions(mode: AttendancePrintMode, showOffice: boolean) {
  const cols: PrintColumn<never>[] = (mode === "day" ? DAY_COLUMNS : PERIOD_COLUMNS) as PrintColumn<never>[];
  return cols.filter((c) => showOffice || !c.officeOnly).map((c) => ({ key: c.key, label: c.label }));
}

function PrintTable<Row extends { employee: { id?: string } }>({
  columns,
  rows
}: {
  columns: PrintColumn<Row>[];
  rows: Row[];
}) {
  return (
    <table className="att-print-table">
      <thead>
        <tr>
          <th className="col-no">No.</th>
          {columns.map((c) => (
            <th key={c.key} className={c.className}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={row.employee.id ?? index}>
            <td className="num col-no">{index + 1}</td>
            {columns.map((c) => (
              <td key={c.key} className={[c.num ? "num" : "", c.className ?? ""].join(" ").trim() || undefined}>
                {c.render(row)}
              </td>
            ))}
          </tr>
        ))}
        {!rows.length ? (
          <tr>
            <td colSpan={columns.length + 1}>No employees match this filter.</td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}

/**
 * Landscape page. The @top-left margin box replaces the browser's own header/footer
 * (URL, date, title) in Chrome / Edge 131+, so only "Workforce · Attendance" prints there.
 */
const PRINT_PAGE_CSS = `@media print {
  @page {
    size: A4 landscape;
    margin: 12mm 10mm 8mm;
    @top-left {
      content: "Workforce \\00B7  Attendance";
      font: 8pt Calibri, "Segoe UI", Arial, sans-serif;
      color: #555;
    }
  }
}`;

export function AttendancePrintReport({
  mode,
  period,
  officeNames,
  showOffice,
  hiddenColumns,
  dayRows,
  periodRows
}: {
  mode: AttendancePrintMode;
  period: string;
  officeNames: string[];
  showOffice: boolean;
  /** Column keys the user unchecked in the print dialog. */
  hiddenColumns?: ReadonlySet<string>;
  dayRows: AttendanceDayRosterRow[];
  periodRows: AttendanceMonthSummaryRow[];
}) {
  useCleanPrintTitle();
  const officesLine = officeNames.length ? officeNames.join(", ") : "-";
  const visible = <Row,>(cols: PrintColumn<Row>[]) =>
    cols.filter((c) => (showOffice || !c.officeOnly) && !hiddenColumns?.has(c.key));

  return (
    <div className="attendance-print-report hidden print:block">
      {/* Landscape only while this report is on the page, so every column fits the sheet. */}
      <style>{PRINT_PAGE_CSS}</style>
      <header className="att-print-header">
        <p className="att-print-eyebrow">Workforce · Attendance</p>
        <h1>Attendance report</h1>
        <div className="att-print-meta">
          <div>
            <span className="att-print-meta-label">Offices</span>
            <span>{officesLine}</span>
          </div>
          <div>
            <span className="att-print-meta-label">{mode === "day" ? "Date" : "Period"}</span>
            <span>{period}</span>
          </div>
        </div>
      </header>

      {mode === "day" ? (
        <PrintTable columns={visible(DAY_COLUMNS)} rows={dayRows} />
      ) : (
        <PrintTable columns={visible(PERIOD_COLUMNS)} rows={periodRows} />
      )}

      <p className="att-print-footer">{periodLabel(mode, period)}</p>
    </div>
  );
}

export function attendancePrintPeriod(mode: AttendancePrintMode, opts: {
  date: string;
  month: { year: number; month: number };
  rangeFrom: string;
  rangeTo: string;
}) {
  if (mode === "day") return formatDate(opts.date);
  if (mode === "month") {
    const start = `${opts.month.year}-${String(opts.month.month).padStart(2, "0")}-01`;
    const label = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(start));
    return label;
  }
  return formatDateRange(opts.rangeFrom, opts.rangeTo);
}

/** Unique office names for the print header (never “All offices”). */
export function attendancePrintOfficeNames(args: {
  officeId: string;
  catalog: { id: string; name: string }[];
  fallbackNames: string[];
  rowOffices: ({ id?: string; name?: string } | null | undefined)[];
}) {
  if (args.officeId) {
    const match = args.catalog.find((o) => o.id === args.officeId);
    if (match?.name) return [match.name];
  }

  const fromRows = [
    ...new Set(
      args.rowOffices
        .map((o) => o?.name?.trim())
        .filter((n): n is string => !!n)
    )
  ].sort((a, b) => a.localeCompare(b));
  if (fromRows.length) return fromRows;

  if (args.catalog.length) return args.catalog.map((o) => o.name).filter(Boolean);

  return args.fallbackNames.filter(Boolean);
}
