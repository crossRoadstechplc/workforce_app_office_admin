import {
  PDF_COLORS,
  TONES,
  beginBox,
  boxInner,
  createA4Layout,
  drawFooters,
  endBox,
  ensureSpace,
  fill,
  fitText,
  font,
  kvGrid,
  loadImageDataUrl,
  mutedLine,
  safeFilenamePart,
  statGrid,
  stroke,
  subheading,
  table,
  wrapText,
  type Layout,
  type Tone
} from "@/lib/pdf/pdf-kit";
import type { EmployeeReportDetail, EmployeeReportSnapshot, ReportWorksheetRow } from "@/types/employee-report";

/**
 * Employee report PDF (A4 portrait). Layout is mirrored by the employee app
 * (workforce_employee_app/lib/features/reports/pdf/employee_report_pdf.dart). Keep both in sync.
 */

export const REPORT_LOGO_SRC = "/brand/workforce-logo.png";

/** "Prepared by" on every report (matches REPORT_PREPARER in the backend snapshot). */
export const REPORT_PREPARER = "Workforce System";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDate(key: string | null | undefined) {
  if (!key) return "—";
  const [y, m, d] = key.slice(0, 10).split("-");
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

function fmtShort(key: string) {
  const [, m, d] = key.split("-");
  return `${d} ${MONTHS[Number(m) - 1]}`;
}

export function fmtMinutes(min: number | null | undefined) {
  if (!min) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

/**
 * Leave / day values are shown in whole or half days. Balances from the annual-leave ledger can
 * hold schedule-weighted fractions (e.g. 11.84); they are rounded to the nearest half day for display.
 */
export function fmtDays(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  const half = Math.round(n * 2) / 2;
  return Number.isInteger(half) ? String(half) : half.toFixed(1);
}

/** `First_Middle_Last_<from>_to_<to>_report.pdf` (drafts end in `_report_DRAFT.pdf`). */
export function employeeReportFilename(report: Pick<EmployeeReportDetail, "snapshot" | "draft">) {
  const e = report.snapshot.employee;
  const name = safeFilenamePart([e.firstName, e.middleName, e.lastName].filter(Boolean).join("_"));
  const { from, to } = report.snapshot.period;
  return `${name}_${from}_to_${to}_report${report.draft ? "_DRAFT" : ""}.pdf`;
}

export type ReportPdfOptions = {
  /** Admin copy only. The employee app never receives private notes. */
  includePrivateNotes: boolean;
  /** Pass `null` to skip the logo (tests); omitted loads REPORT_LOGO_SRC. */
  logoDataUrl?: string | null;
  /** Stream compression (default true). Tests turn it off to inspect text. */
  compress?: boolean;
};

export async function buildEmployeeReportPdf(report: EmployeeReportDetail, opts: ReportPdfOptions): Promise<Blob> {
  const s = report.snapshot;
  const logo = opts.logoDataUrl === undefined ? await loadImageDataUrl(REPORT_LOGO_SRC) : opts.logoDataUrl;
  const l = await createA4Layout(12, 8, opts.compress ?? true);

  drawHeader(l, report, logo);
  drawIdentity(l, s);
  drawAttendance(l, s);
  drawLeave(l, s);
  if (opts.includePrivateNotes) drawPrivateNotes(l, report);
  if (s.remarks) drawRemarks(l, s);
  drawWorksheet(l, s);
  drawAttendanceDetails(l, s);
  drawSignatures(l, s);

  drawFooters(
    l,
    `${s.organization.name} · ${report.draft ? "DRAFT (not sent)" : report.number} · ${s.employee.firstName} ${s.employee.lastName} · ${
      opts.includePrivateNotes ? "Admin copy · Confidential" : "Confidential"
    }`
  );
  return l.doc.output("blob");
}

function drawHeader(l: Layout, report: EmployeeReportDetail, logo: string | null) {
  const { doc } = l;
  const s = report.snapshot;
  const top = l.margin;
  let textX = l.margin;
  if (logo) {
    doc.addImage(logo, "PNG", l.margin - 1, top - 2, 15, 15, "report-logo", "FAST");
    textX = l.margin + 16;
  }
  font(doc, 12, "bold", PDF_COLORS.text);
  doc.text(fitText(doc, s.organization.name, 85), textX, top + 4.5);
  font(doc, 7, "normal", PDF_COLORS.muted);
  doc.text("Workforce · Employee performance & attendance", textX, top + 9);

  const right = l.pageW - l.margin;
  font(doc, 13, "bold", PDF_COLORS.primary);
  doc.text("EMPLOYEE REPORT", right, top + 4.5, { align: "right", charSpace: 0.3 });
  if (report.draft) {
    font(doc, 7, "bold", PDF_COLORS.warning);
    doc.text(`DRAFT · not sent to employee · ${fmtDate(s.generatedAt)}`, right, top + 9, { align: "right" });
  } else {
    font(doc, 7, "normal", PDF_COLORS.muted);
    doc.text(`${report.number} · Generated ${fmtDate(s.generatedAt)} by ${REPORT_PREPARER}`, right, top + 9, { align: "right" });
  }
  font(doc, 7.2, "bold", PDF_COLORS.body);
  doc.text(`Period: ${fmtDate(s.period.from)} – ${fmtDate(s.period.to)} (${s.period.days} days)`, right, top + 12.8, {
    align: "right"
  });

  stroke(doc, PDF_COLORS.primary, 0.6);
  doc.line(l.margin, top + 16, right, top + 16);
  l.y = top + 20;
}

function drawIdentity(l: Layout, s: EmployeeReportSnapshot) {
  const { doc } = l;
  const e = s.employee;
  const y = l.y;
  fill(doc, PDF_COLORS.primarySoft);
  doc.circle(l.margin + 7, y + 7, 7, "F");
  font(doc, 11, "bold", PDF_COLORS.primary);
  doc.text(e.initials, l.margin + 7, y + 8.6, { align: "center" });

  const nameX = l.margin + 17.5;
  const fullName = [e.firstName, e.middleName, e.lastName].filter(Boolean).join(" ");
  font(doc, 16, "bold", PDF_COLORS.text);
  doc.text(fitText(doc, fullName, 120), nameX, y + 6.2);
  font(doc, 8.2, "normal", PDF_COLORS.muted);
  doc.text(fitText(doc, [e.jobTitle, e.department, e.office].filter(Boolean).join(" · ") || "—", 140), nameX, y + 11.4);

  const statusTone = TONES[e.status === "ACTIVE" ? "success" : "neutral"];
  font(doc, 6.6, "bold", statusTone.fg);
  const label = e.status;
  const w = doc.getTextWidth(label) + 5;
  const sx = l.pageW - l.margin - w;
  fill(doc, statusTone.bg);
  doc.roundedRect(sx, y + 2.6, w, 4.6, 2.3, 2.3, "F");
  doc.text(label, sx + w / 2, y + 5.8, { align: "center" });

  l.y = y + 17;
  const schedule = e.schedule ? [e.schedule.name, e.schedule.summary].filter(Boolean).join(" · ") : null;
  kvGrid(
    l,
    [
      ["Employee code", e.code],
      ["Office", e.office],
      ["Department", e.department],
      ["Job title", e.jobTitle],
      [e.schedule ? `Schedule · ${e.schedule.lateGraceMinutes} min late grace` : "Schedule", schedule, 2],
      ["Supervisor", e.supervisor],
      ["Hire date", fmtDate(e.hireDate)],
      ["Years of service", e.service.label],
      ["Email", e.email],
      ["Phone", e.phone],
      ["Timezone", e.officeTimezone]
    ],
    { x: l.margin, w: l.contentW, cols: 4, rowH: 8 }
  );
  l.y += 3;
}

function drawAttendance(l: Layout, s: EmployeeReportSnapshot) {
  const a = s.attendance;
  const box = beginBox(l, "Attendance", { subtitle: `${fmtDate(s.period.from)} – ${fmtDate(s.period.to)}`, minContent: 30 });
  const { x, w } = boxInner(l);
  statGrid(
    l,
    [
      { label: "Working days", value: String(a.workingDays) },
      { label: "Present", value: String(a.presentDays), tone: "success" },
      { label: "Absent", value: String(a.absentDays), tone: a.absentDays ? "danger" : "default" },
      { label: "Late", value: `${a.lateDays} d`, sub: fmtMinutes(a.lateMinutes), tone: a.lateDays ? "warning" : "default" },
      { label: "Attendance", value: a.attendanceRate == null ? "—" : `${a.attendanceRate}%`, sub: "by absent & late", tone: "primary" },
      {
        label: "Leave days",
        value: fmtDays(a.leaveDays),
        sub: a.leaveHalfDays ? `${a.leaveFullDays ?? 0} full · ${a.leaveHalfDays} half` : undefined
      },
      { label: "Holidays", value: String(a.holidayDays) },
      {
        label: "Early check-in",
        value: a.earlyCheckinMinutes == null ? "—" : fmtMinutes(a.earlyCheckinMinutes),
        sub: "before scheduled start",
        tone: a.earlyCheckinMinutes ? "primary" : "default"
      },
      { label: "Early checkout", value: fmtMinutes(a.earlyCheckoutMinutes), sub: "before scheduled end" },
      { label: "No checkout", value: String(a.missingCheckoutDays), tone: a.missingCheckoutDays ? "warning" : "default" },
      { label: "Corrections", value: String(a.corrections.length) }
    ],
    { x, w, cols: 6 }
  );

  subheading(l, "Approved leave", x, a.approvedLeaves.length ? `${a.approvedLeaves.length} request(s)` : undefined, x + w);
  if (a.approvedLeaves.length) {
    table(
      l,
      [
        { header: "Type", width: 28 },
        { header: "Dates", width: 40 },
        { header: "Days", width: 12, align: "right" },
        { header: "In period", width: 15, align: "right" },
        { header: "Reason", width: w - 95, wrap: true }
      ],
      a.approvedLeaves.map((r) => [
        r.type,
        r.from === r.to ? fmtDate(r.from) : `${fmtShort(r.from)} – ${fmtDate(r.to)}`,
        fmtDays(r.days),
        fmtDays(r.daysInRange),
        [r.reason, r.decisionReason ? `Admin: ${r.decisionReason}` : null].filter(Boolean).join(" — ")
      ]),
      { x, zebra: true, maxWrapLines: 3 }
    );
  } else {
    mutedLine(l, "No approved leave in this period.", x);
  }

  subheading(l, "Attendance corrections", x, a.corrections.length ? `${a.corrections.length} item(s)` : undefined, x + w);
  if (a.corrections.length) {
    table(
      l,
      [
        { header: "Date", width: 22 },
        { header: "Kind", width: 22 },
        { header: "Status", width: 20 },
        { header: "Reason", width: (w - 64) * 0.6, wrap: true },
        { header: "Admin note", width: (w - 64) * 0.4, wrap: true }
      ],
      a.corrections.map((c) => [
        fmtDate(c.date),
        c.kind === "ADMIN_EDIT" ? "Admin edit" : "Request",
        c.status.charAt(0) + c.status.slice(1).toLowerCase(),
        c.reason || "—",
        c.adminNote || ""
      ]),
      {
        x,
        zebra: true,
        maxWrapLines: 3,
        cellStyle: (row, col) => {
          if (col !== 2) return undefined;
          const st = a.corrections[row]?.status;
          const tone = st === "APPROVED" || st === "APPLIED" ? "success" : st === "REJECTED" ? "danger" : "warning";
          return { pill: true, fill: TONES[tone].bg, color: TONES[tone].fg };
        }
      }
    );
  } else {
    mutedLine(l, "No corrections in this period.", x);
  }
  endBox(l, box);
}

function drawLeave(l: Layout, s: EmployeeReportSnapshot) {
  const lv = s.leave;
  const year = s.period.to.slice(0, 4);
  const box = beginBox(l, "Leave", {
    subtitle: lv.annual ? `Annual leave balance as of ${fmtDate(s.generatedAt)}` : undefined,
    minContent: 24
  });
  const { x, w } = boxInner(l);
  if (lv.annual) {
    const b = lv.annual;
    statGrid(
      l,
      [
        { label: "Service", value: s.employee.service.label, sub: `${b.completedYears} full year(s)` },
        { label: "Year grant", value: fmtDays(b.currentYearGrant) },
        { label: "Carried in", value: fmtDays(b.carriedIn) },
        { label: "Used", value: fmtDays(b.used) },
        { label: "Pending", value: fmtDays(b.pending), tone: b.pending ? "warning" : "default" },
        { label: "Net available", value: fmtDays(b.available), tone: "success" }
      ],
      { x, w, cols: 6 }
    );
  } else {
    mutedLine(l, "Annual leave balance is not available for this employee.", x);
  }

  const rq = lv.requestsInRange;
  subheading(
    l,
    "Leave taken by type",
    x,
    `Requests in period: ${rq.approved} approved · ${rq.pending} pending · ${rq.rejected} rejected`,
    x + w
  );
  if (lv.byType.length) {
    table(
      l,
      [
        { header: "Leave type", width: w - 96 },
        { header: "Taken in period", width: 32, align: "right" },
        { header: `Taken in ${year}`, width: 32, align: "right" },
        { header: "Balance tracked", width: 32, align: "center" }
      ],
      lv.byType.map((t) => [t.type, fmtDays(t.takenInRange), fmtDays(t.takenThisYear), t.tracksBalance ? "Yes" : "No"]),
      { x, zebra: true }
    );
  } else {
    mutedLine(l, `No approved leave in ${year}.`, x);
  }
  endBox(l, box);
}

function noteBlock(l: Layout, x: number, w: number, heading: string, body: string) {
  const { doc } = l;
  font(doc, 7.4, "normal");
  const lines = wrapText(doc, body, w - 2);
  ensureSpace(l, 8);
  font(doc, 7.2, "bold", PDF_COLORS.body);
  doc.text(fitText(doc, heading, w), x, l.y + 2.6);
  l.y += 4;
  font(doc, 7.4, "normal", PDF_COLORS.text);
  for (const line of lines) {
    ensureSpace(l, 3.4);
    doc.text(line, x, l.y + 2.4);
    l.y += 3.3;
  }
  l.y += 1.6;
}

function drawPrivateNotes(l: Layout, report: EmployeeReportDetail) {
  const notes = report.privateNotes ?? [];
  const box = beginBox(l, "Private notes", { subtitle: "Confidential · visible to you only", minContent: 10, accent: PDF_COLORS.warning });
  const { x, w } = boxInner(l);
  if (!notes.length) mutedLine(l, "You have no private notes for this period.", x);
  for (const n of notes) noteBlock(l, x, w, [fmtDate(n.noteDate), n.title].filter(Boolean).join(" · "), n.description);
  endBox(l, box);
}

function drawRemarks(l: Layout, s: EmployeeReportSnapshot) {
  const box = beginBox(l, "Admin remarks", { subtitle: s.createdBy.name, minContent: 10 });
  const { x, w } = boxInner(l);
  font(l.doc, 7.8, "normal", PDF_COLORS.text);
  for (const line of wrapText(l.doc, s.remarks ?? "", w - 2)) {
    ensureSpace(l, 3.6);
    l.doc.text(line, x, l.y + 2.5);
    l.y += 3.5;
  }
  endBox(l, box);
}

function sectionHeading(l: Layout, title: string, legend: [string, Tone][] = []) {
  const { doc } = l;
  ensureSpace(l, 20);
  font(doc, 8, "bold", PDF_COLORS.text);
  doc.text(title, l.margin, l.y + 3, { charSpace: 0.2 });
  let lx = l.pageW - l.margin;
  font(doc, 6.3, "normal", PDF_COLORS.muted);
  for (const [label, tone] of [...legend].reverse()) {
    const tw = doc.getTextWidth(label);
    lx -= tw;
    doc.text(label, lx, l.y + 3);
    fill(doc, TONES[tone].fg);
    doc.circle(lx - 1.6, l.y + 2.2, 0.8, "F");
    lx -= 5;
  }
  l.y += 5.5;
}

/** Label shown in the description cell on days without a check-in. */
function absenceLabel(r: ReportWorksheetRow): { text: string; tone: Tone } | null {
  if (r.checkIn) return null;
  if (r.state === "ABSENT") return { text: "Absent", tone: "danger" };
  if (r.state === "LEAVE") {
    const half = r.leaveSession ? r.leaveSession !== "FULL" : r.leaveFraction != null && r.leaveFraction < 1;
    const part = half ? " (half day)" : "";
    return { text: `${r.leaveType ?? "Approved"} leave${part}`, tone: "primary" };
  }
  if (r.state === "HOLIDAY") return { text: "Holiday", tone: "neutral" };
  return null;
}

/** Worksheet text; v1 snapshots had no description, so they fall back to the day note. */
function descriptionOf(s: EmployeeReportSnapshot, r: ReportWorksheetRow) {
  return s.version >= 2 ? r.description ?? null : r.description ?? r.note ?? null;
}

/** Date · Day · In · Out · Description. Weekends / off days without a check-in are left out. */
function drawWorksheet(l: Layout, s: EmployeeReportSnapshot) {
  sectionHeading(l, "DAILY WORKSHEET", [
    ["Absent", "danger"],
    ["Leave", "primary"],
    ["Holiday", "neutral"]
  ]);
  const rows = s.worksheet.filter((r) => !(r.state === "OFF" && !r.checkIn));
  if (!rows.length) {
    mutedLine(l, "No working days in this period.", l.margin);
    return;
  }
  const fixed = 18 + 10 + 12 + 12;
  table(
    l,
    [
      { header: "Date", width: 18 },
      { header: "Day", width: 10 },
      { header: "In", width: 12 },
      { header: "Out", width: 12 },
      { header: "Description", width: l.contentW - fixed, wrap: true }
    ],
    rows.map((r) => {
      const label = absenceLabel(r);
      const description = descriptionOf(s, r);
      return [
        fmtShort(r.date),
        r.weekday,
        r.checkIn ?? "",
        r.checkOut ?? (r.checkIn ? "—" : ""),
        label ? label.text : description || "No worksheet submitted"
      ];
    }),
    {
      x: l.margin,
      fontSize: 7,
      rowH: 4.6,
      zebra: true,
      maxWrapLines: 6,
      cellStyle: (i, col) => {
        if (col !== 4) return undefined;
        const r = rows[i]!;
        const label = absenceLabel(r);
        if (label) return { pill: true, fill: TONES[label.tone].bg, color: TONES[label.tone].fg };
        if (!descriptionOf(s, r)) return { color: PDF_COLORS.subtle };
        return undefined;
      }
    }
  );
}

/** Late arrivals, absences and missing checkouts listed day by day, at the end of the report. */
function drawAttendanceDetails(l: Layout, s: EmployeeReportSnapshot) {
  l.y += 3;
  sectionHeading(l, "ATTENDANCE DETAILS");
  const x = l.margin;
  const w = l.contentW;
  const sched = (r: ReportWorksheetRow) => (r.scheduledIn && r.scheduledOut ? `${r.scheduledIn}–${r.scheduledOut}` : "—");

  const late = s.worksheet.filter((r) => r.lateMinutes > 0);
  subheading(l, "Late arrivals", x, late.length ? `${late.length} day(s) · ${fmtMinutes(s.attendance.lateMinutes)} total` : undefined, x + w);
  if (late.length) {
    table(
      l,
      [
        { header: "Date", width: 22 },
        { header: "Day", width: 10 },
        { header: "Scheduled", width: 22 },
        { header: "Check-in", width: 16 },
        { header: "Late", width: 14, align: "right" },
        { header: "Reason", width: w - 84, wrap: true }
      ],
      late.map((r) => [fmtDate(r.date), r.weekday, sched(r), r.checkIn ?? "—", fmtMinutes(r.lateMinutes), r.lateReason ?? r.note ?? "—"]),
      { x, zebra: true, maxWrapLines: 3, cellStyle: (_i, col) => (col === 4 ? { color: TONES.warning.fg, bold: true } : undefined) }
    );
  } else {
    mutedLine(l, "None in this period.", x);
  }

  const absent = s.worksheet.filter((r) => r.state === "ABSENT");
  subheading(l, "Absences", x, absent.length ? `${absent.length} day(s)` : undefined, x + w);
  if (absent.length) {
    table(
      l,
      [
        { header: "Date", width: 22 },
        { header: "Day", width: 10 },
        { header: "Scheduled", width: 22 },
        { header: "Note", width: w - 54 }
      ],
      absent.map((r) => [fmtDate(r.date), r.weekday, sched(r), "Not checked in, no approved leave"]),
      { x, zebra: true, cellStyle: (_i, col) => (col === 3 ? { color: TONES.danger.fg } : undefined) }
    );
  } else {
    mutedLine(l, "None in this period.", x);
  }

  const noCheckout = s.worksheet.filter((r) => r.state === "MISSING_CHECKOUT" || r.state === "OPEN");
  subheading(l, "No checkout", x, noCheckout.length ? `${noCheckout.length} day(s)` : undefined, x + w);
  if (noCheckout.length) {
    table(
      l,
      [
        { header: "Date", width: 22 },
        { header: "Day", width: 10 },
        { header: "Check-in", width: 16 },
        { header: "Note", width: w - 48 }
      ],
      noCheckout.map((r) => [fmtDate(r.date), r.weekday, r.checkIn ?? "—", r.state === "OPEN" ? "Still checked in" : "Checkout not recorded"]),
      { x, zebra: true }
    );
  } else {
    mutedLine(l, "None in this period.", x);
  }
}

function drawSignatures(l: Layout, s: EmployeeReportSnapshot) {
  const { doc } = l;
  ensureSpace(l, 22);
  l.y += 8;
  const colW = (l.contentW - 10) / 2;
  const sigs = [
    { role: "Prepared by", name: REPORT_PREPARER },
    { role: "Employee acknowledgement", name: `${s.employee.firstName} ${s.employee.lastName}` }
  ];
  sigs.forEach((sig, i) => {
    const x = l.margin + i * (colW + 10);
    stroke(doc, PDF_COLORS.subtle, 0.25);
    doc.line(x, l.y, x + colW, l.y);
    font(doc, 6.8, "bold", PDF_COLORS.muted);
    doc.text(sig.role.toUpperCase(), x, l.y + 3.6, { charSpace: 0.15 });
    font(doc, 8, "normal", PDF_COLORS.text);
    doc.text(sig.name, x, l.y + 7.6);
  });
  l.y += 12;
}
