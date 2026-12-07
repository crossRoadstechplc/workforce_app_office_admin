"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Camera, ChevronDown, Clock, Monitor, Printer, Search, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { TenantOpsGate } from "@/components/auth/role-gates";
import {
  AttendancePhotoLightbox,
  AttendancePhotoStack,
  AttendancePhotoThumb,
  locationPhotoTitle,
  locationPhotoType,
  locationSourceLabel,
  type AttendancePhotoPreview
} from "@/components/attendance/attendance-photo";
import {
  AttendancePrintReport,
  attendancePrintColumnOptions,
  attendancePrintOfficeNames,
  attendancePrintPeriod
} from "@/components/attendance/attendance-print-report";
import { DateDayPicker, defaultOpsDate } from "@/components/ops/date-day-picker";
import { MonthYearPicker, defaultOpsMonth } from "@/components/ops/month-year-picker";
import { OfficeFilter } from "@/components/ops/office-filter";
import { OpsSummaryStrip } from "@/components/ops/ops-summary-strip";
import { useAuth } from "@/features/auth/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/badge";
import { FilterBar } from "@/components/ui/filter-bar";
import { Table, TableBody, TableEmpty, TableHead, TableRow, TableShell, Td, Th } from "@/components/ui/table-shell";
import { tenantContextApi } from "@/features/context/tenant-context-api";
import { operationsApi } from "@/features/operations/operations-api";
import { employeeName, formatCheckoutDateTime, formatDate, formatDateTime, formatLateMinutes, formatLeaveDays, minutesToHours } from "@/lib/utils/format";
import type { AttendanceDayRosterRow, Timesheet } from "@/types/operations";

export default function AttendancePage() {
  return (
    <TenantOpsGate>
      <AttendancePageInner />
    </TenantOpsGate>
  );
}

function AttendancePageInner() {
  const { isOfficeAdmin, user } = useAuth();
  const showOfficeFilter = !isOfficeAdmin;
  const officeLabel = user?.offices?.map((o) => o.name).join(", ");
  const router = useRouter();
  const qc = useQueryClient();

  const [mode, setMode] = useState<"day" | "month" | "range">("day");
  const [date, setDate] = useState(defaultOpsDate);
  const [month, setMonth] = useState(defaultOpsMonth);
  const [rangeFrom, setRangeFrom] = useState(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}-01`;
  });
  const [rangeTo, setRangeTo] = useState(defaultOpsDate);
  const [officeId, setOfficeId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [selectedTimesheetId, setSelectedTimesheetId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<AttendancePhotoPreview[] | null>(null);
  const [printDialogOpen, setPrintDialogOpen] = useState(false);
  // Columns unchecked in the print dialog, kept per table shape (day roster vs. period summary).
  const [hiddenDayColumns, setHiddenDayColumns] = useState<Set<string>>(() => new Set());
  const [hiddenPeriodColumns, setHiddenPeriodColumns] = useState<Set<string>>(() => new Set());

  const dayParams = useMemo(() => {
    const p = new URLSearchParams({ date });
    if (officeId) p.set("officeId", officeId);
    if (status) p.set("status", status);
    return p;
  }, [date, officeId, status]);

  const monthParams = useMemo(() => {
    const p = new URLSearchParams({ year: String(month.year), month: String(month.month) });
    if (officeId) p.set("officeId", officeId);
    return p;
  }, [month, officeId]);

  const rangeParams = useMemo(() => {
    const p = new URLSearchParams({ from: rangeFrom, to: rangeTo });
    if (officeId) p.set("officeId", officeId);
    return p;
  }, [rangeFrom, rangeTo, officeId]);

  const dayQuery = useQuery({
    queryKey: ["attendance-day-roster", dayParams.toString()],
    queryFn: () => operationsApi.attendanceDayRoster(dayParams),
    enabled: mode === "day"
  });

  const monthQuery = useQuery({
    queryKey: ["attendance-month-summary", monthParams.toString()],
    queryFn: () => operationsApi.attendanceMonthSummary(monthParams),
    enabled: mode === "month"
  });

  const rangeQuery = useQuery({
    queryKey: ["attendance-range-summary", rangeParams.toString()],
    queryFn: () => operationsApi.attendanceRangeSummary(rangeParams),
    enabled: mode === "range" && rangeFrom <= rangeTo
  });

  const configQuery = useQuery({
    queryKey: ["attendance-config"],
    queryFn: () => operationsApi.attendanceConfig()
  });

  const officesQuery = useQuery({
    queryKey: ["tenant-context"],
    queryFn: tenantContextApi.get,
    enabled: showOfficeFilter
  });

  const configMutate = useMutation({
    mutationFn: (input: {
      photoRequiredEnabled?: boolean;
      desktopSkipLocationEnabled?: boolean;
      iosSkipLocationEnabled?: boolean;
      autoCheckoutEnabled?: boolean;
      autoCheckoutTime?: string;
    }) => operationsApi.updateAttendanceConfig(input),
    onSuccess: (data) => {
      toast.success("Setting saved");
      qc.setQueryData(["attendance-config"], data);
    },
    onError: (e: Error) => toast.error(e.message)
  });

  const detail = useQuery({
    queryKey: ["timesheet", selectedTimesheetId],
    queryFn: () => operationsApi.timesheet(selectedTimesheetId!),
    enabled: !!selectedTimesheetId
  });

  const periodQuery = mode === "month" ? monthQuery : rangeQuery;
  const loading = mode === "day" ? dayQuery.isLoading : periodQuery.isLoading;
  if (loading) return <PageSkeleton />;

  const dayItems = (dayQuery.data?.items ?? []).filter((row) => matchesSearch(row.employee, search));
  const periodItems = (periodQuery.data?.items ?? []).filter((row) => matchesSearch(row.employee, search));
  const d = detail.data as Timesheet | undefined;
  const todayMax = defaultOpsDate();
  const printPeriod = attendancePrintPeriod(mode, { date, month, rangeFrom, rangeTo });
  const printOfficeNames = attendancePrintOfficeNames({
    officeId,
    catalog: officesQuery.data?.offices ?? [],
    fallbackNames: user?.offices?.map((o) => o.name) ?? (officeLabel ? officeLabel.split(", ") : []),
    rowOffices: (mode === "day" ? dayItems : periodItems).map((row) => row.office)
  });
  const printColumnOptions = attendancePrintColumnOptions(mode, showOfficeFilter);
  const hiddenColumns = mode === "day" ? hiddenDayColumns : hiddenPeriodColumns;
  const setHiddenColumns = mode === "day" ? setHiddenDayColumns : setHiddenPeriodColumns;
  const selectedColumnCount = printColumnOptions.filter((c) => !hiddenColumns.has(c.key)).length;

  const toggleColumn = (key: string, checked: boolean) => {
    setHiddenColumns((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const confirmPrint = () => {
    setPrintDialogOpen(false);
    // Let the dialog unmount before the browser snapshots the page for printing.
    window.setTimeout(() => window.print(), 150);
  };

  return (
    <div className="min-w-0 space-y-6">
      <AttendancePrintReport
        mode={mode}
        period={printPeriod}
        officeNames={printOfficeNames}
        showOffice={showOfficeFilter}
        hiddenColumns={hiddenColumns}
        dayRows={dayItems}
        periodRows={periodItems}
      />

      <div className="space-y-6 print:hidden">
      <PageHeader
        title={isOfficeAdmin ? "Office attendance" : "Attendance"}
        description={
          isOfficeAdmin
            ? `Review daily attendance for ${officeLabel ?? "your assigned offices"}.`
            : "Full employee roster by day, month, or custom date range - exception counts and location evidence."
        }
        action={
          <Button type="button" variant="outline" onClick={() => setPrintDialogOpen(true)}>
            <Printer className="size-4" />
            Print
          </Button>
        }
      />

      {configQuery.data && (
        <Card>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-expanded={settingsOpen}
          >
            <div>
              <CardTitle className="text-base">Attendance settings</CardTitle>
              <p className="mt-1 text-sm text-slate-500">Photos, company PC location, and automatic checkout.</p>
            </div>
            <ChevronDown className={`size-5 shrink-0 text-slate-500 transition ${settingsOpen ? "rotate-180" : ""}`} />
          </button>
          {settingsOpen && (
          <div className="divide-y border-t">
            <CardHeader className="flex flex-row items-center justify-between gap-4 py-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Camera className="size-4 text-slate-500" />
                Check-in / check-out photos
              </CardTitle>
              {showOfficeFilter ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={configQuery.data.photoRequiredEnabled}
                  aria-label="Check-in and check-out photos"
                  disabled={configMutate.isPending}
                  onClick={() => configMutate.mutate({ photoRequiredEnabled: !configQuery.data!.photoRequiredEnabled })}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 ${
                    configQuery.data.photoRequiredEnabled ? "bg-blue-600" : "bg-slate-200"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block size-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                      configQuery.data.photoRequiredEnabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              ) : (
                <span
                  className={`size-2.5 shrink-0 rounded-full ${configQuery.data.photoRequired ? "bg-blue-600" : "bg-slate-300"}`}
                  aria-label={configQuery.data.photoRequired ? "Enabled" : "Disabled"}
                />
              )}
            </CardHeader>
            <CardHeader className="flex flex-row items-center justify-between gap-4 py-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Monitor className="size-4 text-slate-500" />
                  Skip location on company PC
                </CardTitle>
                <p className="mt-1 text-sm text-slate-500">Phones still need GPS. Laptops and desktops can check in without it.</p>
              </div>
              {showOfficeFilter ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={configQuery.data.desktopSkipLocationEnabled}
                  aria-label="Skip location on company PC"
                  disabled={configMutate.isPending}
                  onClick={() =>
                    configMutate.mutate({ desktopSkipLocationEnabled: !configQuery.data!.desktopSkipLocationEnabled })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 ${
                    configQuery.data.desktopSkipLocationEnabled ? "bg-blue-600" : "bg-slate-200"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block size-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                      configQuery.data.desktopSkipLocationEnabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              ) : (
                <span
                  className={`size-2.5 shrink-0 rounded-full ${configQuery.data.desktopSkipLocationEnabled ? "bg-blue-600" : "bg-slate-300"}`}
                  aria-label={configQuery.data.desktopSkipLocationEnabled ? "Enabled" : "Disabled"}
                />
              )}
            </CardHeader>
            <CardHeader className="flex flex-row items-center justify-between gap-4 py-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Smartphone className="size-4 text-slate-500" />
                  Skip location on iPhone / iPad
                </CardTitle>
                <p className="mt-1 text-sm text-slate-500">
                  iOS devices (app, Safari and other iOS browsers) can check in without GPS, like company PCs. These
                  records are marked &quot;location skipped&quot;. Android still needs GPS.
                </p>
              </div>
              {showOfficeFilter ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={configQuery.data.iosSkipLocationEnabled}
                  aria-label="Skip location on iPhone and iPad"
                  disabled={configMutate.isPending}
                  onClick={() =>
                    configMutate.mutate({ iosSkipLocationEnabled: !configQuery.data!.iosSkipLocationEnabled })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 ${
                    configQuery.data.iosSkipLocationEnabled ? "bg-blue-600" : "bg-slate-200"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block size-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                      configQuery.data.iosSkipLocationEnabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              ) : (
                <span
                  className={`size-2.5 shrink-0 rounded-full ${configQuery.data.iosSkipLocationEnabled ? "bg-blue-600" : "bg-slate-300"}`}
                  aria-label={configQuery.data.iosSkipLocationEnabled ? "Enabled" : "Disabled"}
                />
              )}
            </CardHeader>
            <CardHeader className="flex flex-row items-center justify-between gap-4 py-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Clock className="size-4 text-slate-500" />
                  Automatic checkout
                </CardTitle>
                <p className="mt-1 text-sm text-slate-500">
                  Close open shifts at a set local time when employees forget to check out.
                </p>
              </div>
              {showOfficeFilter ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={configQuery.data.autoCheckoutEnabled}
                  aria-label="Automatic checkout"
                  disabled={configMutate.isPending}
                  onClick={() =>
                    configMutate.mutate({ autoCheckoutEnabled: !configQuery.data!.autoCheckoutEnabled })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 ${
                    configQuery.data.autoCheckoutEnabled ? "bg-blue-600" : "bg-slate-200"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block size-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                      configQuery.data.autoCheckoutEnabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              ) : (
                <span
                  className={`size-2.5 shrink-0 rounded-full ${configQuery.data.autoCheckoutEnabled ? "bg-blue-600" : "bg-slate-300"}`}
                  aria-label={configQuery.data.autoCheckoutEnabled ? "Enabled" : "Disabled"}
                />
              )}
            </CardHeader>
            {showOfficeFilter && (
              <div className="px-6 pb-4">
                <Label htmlFor="auto-checkout-time">Auto checkout time</Label>
                <Input
                  id="auto-checkout-time"
                  type="time"
                  className="mt-1.5 max-w-[10rem]"
                  disabled={!configQuery.data.autoCheckoutEnabled || configMutate.isPending}
                  value={configQuery.data.autoCheckoutTime}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (!value) return;
                    configMutate.mutate({ autoCheckoutTime: value });
                  }}
                />
              </div>
            )}
          </div>
          )}
        </Card>
      )}

      <FilterBar>
        <div className="space-y-1.5">
          <Label>View</Label>
          <div className="flex rounded-lg border p-1">
            <Button type="button" size="sm" className="flex-1" variant={mode === "day" ? "default" : "ghost"} onClick={() => setMode("day")}>
              Day
            </Button>
            <Button type="button" size="sm" className="flex-1" variant={mode === "month" ? "default" : "ghost"} onClick={() => setMode("month")}>
              Month
            </Button>
            <Button type="button" size="sm" className="flex-1" variant={mode === "range" ? "default" : "ghost"} onClick={() => setMode("range")}>
              Range
            </Button>
          </div>
        </div>
        {mode === "day" && <DateDayPicker value={date} onChange={setDate} />}
        {mode === "month" && <MonthYearPicker year={month.year} month={month.month} onChange={setMonth} />}
        {mode === "range" && (
          <>
            <div className="space-y-1.5">
              <Label>From</Label>
              <Input
                type="date"
                value={rangeFrom}
                max={rangeTo < todayMax ? rangeTo : todayMax}
                onChange={(e) => setRangeFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>To</Label>
              <Input
                type="date"
                value={rangeTo}
                min={rangeFrom}
                max={todayMax}
                onChange={(e) => setRangeTo(e.target.value)}
              />
            </div>
          </>
        )}
        <OfficeFilter visible={showOfficeFilter} value={officeId} onChange={setOfficeId} />
        {mode === "day" && (
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {[
                "PRESENT_ON_TIME",
                "PRESENT_LATE",
                "COMPLETED_ON_TIME",
                "COMPLETED_LATE",
                "NOT_CHECKED_IN",
                "ON_LEAVE",
                "PUBLIC_HOLIDAY",
                "NON_WORKING_DAY"
              ].map((s) => (
                <option key={s} value={s}>
                  {s === "ON_LEAVE"
                    ? "Approved leave"
                    : s === "PUBLIC_HOLIDAY"
                      ? "Holiday"
                      : s === "NOT_CHECKED_IN"
                        ? "Missing check-in"
                        : s.replaceAll("_", " ")}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="relative min-w-0 flex-1 xl:min-w-56">
          <Label>Search</Label>
          <div className="relative mt-1.5">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input className="pl-9" placeholder="Search by name or code" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </FilterBar>

      {mode === "day" && dayQuery.data && (
        <OpsSummaryStrip
          metrics={[
            { label: "Employees", value: dayQuery.data.counts.totalEmployees },
            { label: "Checked in", value: dayQuery.data.counts.checkedIn, tone: "success" },
            { label: "Not checked in", value: dayQuery.data.counts.notCheckedIn, tone: "warning" },
            { label: "Approved leave", value: dayQuery.data.counts.onLeave },
            { label: "Holiday", value: dayQuery.data.counts.onHoliday ?? 0 }
          ]}
        />
      )}

      {(mode === "month" || mode === "range") && periodQuery.data && (
        <OpsSummaryStrip
          metrics={[
            { label: "Employees", value: periodQuery.data.counts.totalEmployees },
            { label: "Missing check-in days", value: periodQuery.data.counts.totalMissingCheckInDays, tone: "warning" },
            { label: "Employees missing check-in", value: periodQuery.data.counts.employeesMissingCheckIn },
            { label: "Holiday days", value: periodQuery.data.counts.totalHolidayDays ?? 0 },
            { label: "Employee checkouts", value: periodQuery.data.counts.totalEmployeeCheckouts },
            { label: "System checkouts", value: periodQuery.data.counts.totalSystemCheckouts, tone: "warning" }
          ]}
        />
      )}

      {mode === "day" ? (
        <TableShell>
          <Table>
            <TableHead>
              <tr>
                {["Employee", ...(showOfficeFilter ? ["Office"] : []), "Photo", "Check in", "Checkout", "Checkout by", "Late", "Worked", "Status", ""].map((h) => (
                  <Th key={h || "actions"}>{h}</Th>
                ))}
              </tr>
            </TableHead>
            <TableBody>
              {dayItems.map((row) => (
                <DayRow
                  key={row.employee.id}
                  row={row}
                  showOffice={showOfficeFilter}
                  onView={() => {
                    if (row.timesheet) setSelectedTimesheetId(row.timesheet.id);
                  }}
                  onOpenPhoto={setPhotoPreview}
                />
              ))}
              {!dayItems.length && <TableEmpty colSpan={showOfficeFilter ? 10 : 9}>No employees match this filter.</TableEmpty>}
            </TableBody>
          </Table>
        </TableShell>
      ) : (
        <TableShell>
          <Table>
            <TableHead>
              <tr>
                {["Employee", ...(showOfficeFilter ? ["Office"] : []), "Working days", "Present (days)", "Leave (days)", "Holiday (days)", "Late (days)", "No check-in (days)", "Employee checkout (days)", "System checkout (days)", "Remarks", ""].map((h) => (
                  <Th key={h || "actions"}>{h}</Th>
                ))}
              </tr>
            </TableHead>
            <TableBody>
              {periodItems.map((row) => (
                <TableRow key={row.employee.id}>
                  <Td>
                    <div className="font-medium">{employeeName(row.employee)}</div>
                    <div className="text-xs text-slate-500">{row.employee.employeeCode}</div>
                  </Td>
                  {showOfficeFilter && <Td>{row.office?.name ?? ""}</Td>}
                  <Td className="tabular-nums">{formatLeaveDays(row.workingDays)}</Td>
                  <Td className="tabular-nums">{formatLeaveDays(row.presentDays)}</Td>
                  <Td className="tabular-nums">{formatLeaveDays(row.leaveDays)}</Td>
                  <Td className="tabular-nums">{formatLeaveDays(row.holidayDays ?? 0)}</Td>
                  <Td className="tabular-nums">{row.lateDays}</Td>
                  <Td className="font-semibold tabular-nums text-amber-700">{formatLeaveDays(row.missingCheckInDays)}</Td>
                  <Td className="tabular-nums">{row.employeeCheckoutDays}</Td>
                  <Td className="tabular-nums">{row.systemCheckoutDays}</Td>
                  <Td className="max-w-56 text-xs text-slate-600">{row.remarks ?? ""}</Td>
                  <Td>
                    <Button size="sm" variant="ghost" onClick={() => router.push(`/employees/${row.employee.id}`)}>
                      Open
                    </Button>
                  </Td>
                </TableRow>
              ))}
              {!periodItems.length && <TableEmpty colSpan={showOfficeFilter ? 13 : 12}>No employees match this filter.</TableEmpty>}
            </TableBody>
          </Table>
        </TableShell>
      )}

      <Dialog
        open={!!selectedTimesheetId}
        onOpenChange={(v) => {
          if (!v) setSelectedTimesheetId(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogTitle>Attendance detail</DialogTitle>
          <DialogDescription>{d ? `${employeeName(d.employee)} · ${formatDate(d.workDate)}` : "Loading details..."}</DialogDescription>
          {d && (
            <div className="mt-5 space-y-5">
              <div className="grid gap-3 sm:grid-cols-4">
                <Stat l="Check in" v={d.actualCheckIn ? formatDateTime(d.actualCheckIn) : ""} />
                <Stat l="Checkout" v={formatCheckoutDateTime(d)} />
                <Stat l="Checkout by" v={checkOutSourceLabel(d.checkOutSource)} />
                <Stat l="Worked" v={minutesToHours(d.workedMinutes)} />
                <Stat l="Late" v={formatLateMinutes(d.lateMinutes)} />
              </div>
              {d.lateReason && (
                <div className="rounded-lg bg-amber-50 p-4 text-sm">
                  <b>Late reason:</b> {d.lateReason.reasonType}
                  {d.lateReason.reasonDescription ? ` - ${d.lateReason.reasonDescription}` : ""}
                </div>
              )}
              <div>
                <h3 className="mb-2 text-sm font-semibold">Photos & location</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {d.locations?.length ? (
                    d.locations.map((l, i) => {
                      const type = locationPhotoType(l);
                      return (
                        <div className="flex items-center gap-3 rounded-lg border p-3 text-sm" key={i}>
                          <AttendancePhotoThumb
                            url={l.photoUrl}
                            title={locationPhotoTitle(type)}
                            onOpen={setPhotoPreview}
                          />
                          <div>
                            <b>{type.replaceAll("_", " ")}</b>
                            <div className="mt-1 text-slate-500">
                              {locationSourceLabel(l)}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-sm text-slate-500">No location or photo evidence for this timesheet.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={printDialogOpen} onOpenChange={setPrintDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>Print attendance</DialogTitle>
          <DialogDescription>
            Choose the columns to include ({printPeriod}). No. is always printed.
          </DialogDescription>
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-slate-500">
              {selectedColumnCount} of {printColumnOptions.length} selected
            </span>
            <div className="flex gap-3">
              <button
                type="button"
                className="font-medium text-blue-600 hover:underline"
                onClick={() => setHiddenColumns(new Set())}
              >
                Select all
              </button>
              <button
                type="button"
                className="font-medium text-slate-600 hover:underline"
                onClick={() => setHiddenColumns(new Set(printColumnOptions.map((c) => c.key)))}
              >
                Clear
              </button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {printColumnOptions.map((col) => (
              <label
                key={col.key}
                className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-slate-50"
              >
                <Checkbox
                  checked={!hiddenColumns.has(col.key)}
                  onChange={(e) => toggleColumn(col.key, e.target.checked)}
                />
                {col.label}
              </label>
            ))}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPrintDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={confirmPrint} disabled={selectedColumnCount === 0}>
              <Printer className="size-4" />
              Print
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <AttendancePhotoLightbox photos={photoPreview} onClose={() => setPhotoPreview(null)} />
      </div>
    </div>
  );
}

function DayRow({
  row,
  showOffice,
  onView,
  onOpenPhoto
}: {
  row: AttendanceDayRosterRow;
  showOffice: boolean;
  onView: () => void;
  onOpenPhoto: (photos: AttendancePhotoPreview[]) => void;
}) {
  const photos: AttendancePhotoPreview[] = [
    row.timesheet?.checkInPhotoUrl ? { url: row.timesheet.checkInPhotoUrl, title: "Check-in photo" } : null,
    row.timesheet?.checkOutPhotoUrl ? { url: row.timesheet.checkOutPhotoUrl, title: "Check-out photo" } : null
  ].filter((photo): photo is AttendancePhotoPreview => photo !== null);

  return (
    <TableRow>
      <Td>
        <div className="font-medium">{employeeName(row.employee)}</div>
        <div className="text-xs text-slate-500">{row.employee.employeeCode}</div>
      </Td>
      {showOffice && <Td>{row.office?.name ?? ""}</Td>}
      <Td>
        <AttendancePhotoStack photos={photos} onOpen={onOpenPhoto} />
      </Td>
      <Td>
        {row.timesheet?.actualCheckIn ? (
          formatDateTime(row.timesheet.actualCheckIn)
        ) : (
          <span className="text-slate-500">Not checked in</span>
        )}
      </Td>
      <Td>
        {row.timesheet?.actualCheckOut ? formatCheckoutDateTime(row.timesheet) : ""}
      </Td>
      <Td>{row.timesheet?.actualCheckOut ? checkOutSourceLabel(row.timesheet.checkOutSource) : ""}</Td>
      <Td className="tabular-nums">{row.timesheet ? formatLateMinutes(row.timesheet.lateMinutes) : ""}</Td>
      <Td className="tabular-nums">{row.timesheet ? minutesToHours(row.timesheet.workedMinutes) : ""}</Td>
      <Td>
        <div className="space-y-1">
          <StatusBadge status={row.attendanceState} />
          {row.attendanceState === "ON_LEAVE" && row.leave ? (
            <div className="text-xs text-violet-700">
              {row.leave.label ?? "Approved leave"}
              {row.leave.leaveType?.name ? ` · ${row.leave.leaveType.name}` : ""}
            </div>
          ) : null}
          {row.attendanceState === "PUBLIC_HOLIDAY" && row.holiday ? (
            <div className="text-xs text-sky-700">{row.holiday.label ?? row.holiday.nameEn}</div>
          ) : null}
        </div>
      </Td>
      <Td>
        {row.timesheet ? (
          <Button size="sm" variant="ghost" onClick={onView}>
            View
          </Button>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        )}
      </Td>
    </TableRow>
  );
}

function matchesSearch(employee: { firstName?: string; lastName?: string; employeeCode?: string }, search: string) {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return `${employee.firstName ?? ""} ${employee.lastName ?? ""} ${employee.employeeCode ?? ""}`.toLowerCase().includes(q);
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-40 space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Stat({ l, v }: { l: string; v: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <div className="text-xs text-slate-500">{l}</div>
      <div className="mt-1 font-semibold">{v}</div>
    </div>
  );
}

function checkOutSourceLabel(source?: Timesheet["checkOutSource"]) {
  if (source === "EMPLOYEE") return "Employee";
  if (source === "SYSTEM") return "Automatic (system)";
  if (source === "ADMIN") return "Administrator";
  return "";
}
