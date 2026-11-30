import type { EmployeeReportDetail, ReportWorksheetRow } from "@/types/employee-report";

/** Deterministic 60-day report fixture (Mon 2026-09-07 .. Thu 2026-11-05). */
export function reportFixture(days = 60): EmployeeReportDetail {
  const start = Date.UTC(2026, 8, 7);
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const worksheet: ReportWorksheetRow[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start + i * 86_400_000);
    const date = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay();
    const working = dow >= 1 && dow <= 5;
    let state: ReportWorksheetRow["state"] = working ? "PRESENT" : "OFF";
    if (working && i % 11 === 3) state = "LATE";
    if (working && i % 17 === 5) state = "ABSENT";
    if (working && i % 23 === 8) state = "LEAVE";
    if (date === "2026-09-11") state = "HOLIDAY";
    if (date === "2026-10-20") state = "MISSING_CHECKOUT";
    const present = state === "PRESENT" || state === "LATE" || state === "MISSING_CHECKOUT";
    const descriptions = [
      "- Preparing IQA plans for upcoming inspections. - Collecting the Barista students' portfolios and checking assessment evidence against the unit standards before the external verifier visit.",
      "Weekly sync with the operations team; updated the attendance dashboard.",
      ""
    ];
    worksheet.push({
      date,
      weekday: wd[dow]!,
      state,
      scheduledIn: working ? "08:30" : null,
      scheduledOut: working ? "17:30" : null,
      checkIn: present ? (state === "LATE" ? "09:02" : "08:24") : null,
      checkOut: present && state !== "MISSING_CHECKOUT" ? "17:41" : null,
      workedMinutes: present ? 517 : 0,
      lateMinutes: state === "LATE" ? 32 : 0,
      overtimeMinutes: present && i % 5 === 0 ? 11 : 0,
      leaveType: state === "LEAVE" ? "Annual" : null,
      leaveFraction: state === "LEAVE" ? 1 : null,
      leaveSession: state === "LEAVE" ? "FULL" : null,
      earlyCheckinMinutes: present && state !== "LATE" ? 6 : 0,
      description: present ? descriptions[i % 3] || null : null,
      lateReason: state === "LATE" ? "Heavy traffic on the ring road near Bole, delayed by an accident" : null,
      note: state === "LATE" ? "Heavy traffic on the ring road near Bole, delayed by an accident" : null
    });
  }
  return {
    id: "00000000-0000-0000-0000-000000000001",
    number: "RPT-000042",
    employeeId: "e1",
    employee: { id: "e1", employeeCode: "WF-0012", firstName: "Hanna", lastName: "Tesfaye" },
    periodStart: worksheet[0]!.date,
    periodEnd: worksheet[worksheet.length - 1]!.date,
    remarks: "Consistent performer. Please keep late arrivals under control during the rainy season.",
    viewedAt: null,
    createdAt: "2026-11-30T09:00:00.000Z",
    createdBy: { name: "Selam Admin" },
    privateNotes: [
      { id: "n1", noteDate: "2026-09-20", title: "Check-in", description: "Discussed workload; agreed to pair on the Q4 migration." },
      { id: "n2", noteDate: "2026-10-14", title: null, description: "Asked for training budget for cloud certification." }
    ],
    snapshot: {
      version: 3,
      generatedAt: "2026-11-30T09:00:00.000Z",
      period: { from: worksheet[0]!.date, to: worksheet[worksheet.length - 1]!.date, days },
      organization: { name: "Jibbl Technologies" },
      createdBy: { name: "Workforce System" },
      remarks: "Consistent performer. Please keep late arrivals under control during the rainy season.",
      employee: {
        code: "WF-0012",
        firstName: "Hanna",
        middleName: "Girma",
        lastName: "Tesfaye",
        initials: "HT",
        email: "hanna.tesfaye@example.com",
        phone: "+251 911 000 000",
        jobTitle: "Senior Software Engineer",
        status: "ACTIVE",
        department: "Engineering",
        office: "Addis Ababa HQ",
        officeTimezone: "Africa/Addis_Ababa",
        supervisor: "Dawit Bekele",
        hireDate: "2022-03-14",
        service: { years: 4, months: 7, label: "4y 7m" },
        schedule: { name: "Standard", summary: "Mon–Fri 08:30–17:30", lateGraceMinutes: 10 }
      },
      attendance: {
        workingDays: 44,
        presentDays: 38,
        absentDays: 3,
        lateDays: 4,
        holidayDays: 1,
        leaveDays: 9,
        leaveFullDays: 8,
        leaveHalfDays: 2,
        earlyCheckinMinutes: 1897,
        missingCheckoutDays: 0,
        lateMinutes: 128,
        earlyCheckoutMinutes: 15,
        overtimeMinutes: 78,
        workedMinutes: 19646,
        dayMinutes: 540,
        expectedDays: 41,
        absentWeight: 3,
        attendanceRate: 92.68,
        approvedLeaves: [
          { type: "Annual", from: "2026-09-15", to: "2026-09-15", days: 1, daysInRange: 1, reason: "Family event", decisionReason: null },
          { type: "Sick", from: "2026-10-08", to: "2026-10-08", days: 1, daysInRange: 1, reason: "Flu", decisionReason: "Get well soon" }
        ],
        corrections: [
          { date: "2026-09-22", kind: "REQUEST", status: "APPROVED", reason: "Phone battery died before checkout", adminNote: "Verified with supervisor" },
          { date: "2026-10-02", kind: "ADMIN_EDIT", status: "APPLIED", reason: "Corrected checkout time", adminNote: null }
        ]
      },
      leave: {
        annual: {
          hireDate: "2022-03-14",
          completedYears: 4,
          currentYearGrant: 17,
          carriedIn: 6,
          entitledTotal: 23,
          used: 5,
          pending: 1,
          expired: 0,
          available: 17,
          nextAnniversary: "2027-03-14"
        },
        byType: [
          { type: "Annual", code: "ANNUAL", tracksBalance: true, takenInRange: 1, takenThisYear: 5 },
          { type: "Sick", code: "SICK", tracksBalance: false, takenInRange: 1, takenThisYear: 2 }
        ],
        requestsInRange: { approved: 2, pending: 1, rejected: 0, cancelled: 0 }
      },
      worksheet
    }
  };
}
