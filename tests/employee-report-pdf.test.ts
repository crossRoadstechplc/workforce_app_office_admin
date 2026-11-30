// @vitest-environment node
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildEmployeeReportPdf, employeeReportFilename, fmtDays, fmtMinutes } from "@/lib/reports/employee-report-pdf";
import { reportFixture } from "./fixtures/employee-report";

async function pdfText(blob: Blob) {
  return Buffer.from(await blob.arrayBuffer()).toString("latin1");
}

function pageCount(raw: string) {
  return (raw.match(/\/Type \/Page\b(?!s)/g) ?? []).length;
}

describe("buildEmployeeReportPdf", () => {
  it("renders a multi-page admin copy with private notes", async () => {
    const blob = await buildEmployeeReportPdf(reportFixture(60), { includePrivateNotes: true, logoDataUrl: null, compress: false });
    const raw = await pdfText(blob);
    expect(raw.startsWith("%PDF")).toBe(true);
    expect(pageCount(raw)).toBeGreaterThanOrEqual(2);
    expect(raw).toContain("PRIVATE NOTES");
    expect(raw).toContain("ATTENDANCE DETAILS");
    expect(raw).not.toContain("Coming soon");
    expect(raw).not.toContain("ENTITLED");
    expect(raw).not.toContain("ANNIVERSARY");
    expect(raw).toContain("EARLY CHECK-IN");
    expect(raw).toContain("Workforce System");
    expect(raw).toContain("8 full");
    expect(raw).not.toContain("WORKED");
    expect(raw).not.toContain("Signature / date");
    expect(raw).not.toContain("OVERTIME");
    // Visual check: REPORT_PDF_OUT=<dir> npx vitest run tests/employee-report-pdf.test.ts
    if (process.env.REPORT_PDF_OUT) {
      const logo = `data:image/png;base64,${readFileSync("public/brand/workforce-logo.png").toString("base64")}`;
      const withLogo = await buildEmployeeReportPdf(reportFixture(60), { includePrivateNotes: true, logoDataUrl: logo });
      writeFileSync(`${process.env.REPORT_PDF_OUT}/admin-copy.pdf`, Buffer.from(await withLogo.arrayBuffer()));
    }
  });

  it("omits private notes from the employee copy", async () => {
    const blob = await buildEmployeeReportPdf(reportFixture(60), { includePrivateNotes: false, logoDataUrl: null, compress: false });
    const raw = await pdfText(blob);
    expect(raw).not.toContain("PRIVATE NOTES");
    expect(raw).toContain("ADMIN REMARKS");
  });

  it("names files by number, employee and period", () => {
    expect(employeeReportFilename(reportFixture(10))).toBe("Hanna_Girma_Tesfaye_2026-09-07_to_2026-09-16_report.pdf");
    expect(employeeReportFilename({ ...reportFixture(10), draft: true })).toBe(
      "Hanna_Girma_Tesfaye_2026-09-07_to_2026-09-16_report_DRAFT.pdf"
    );
    expect(fmtMinutes(517)).toBe("8h 37m");
    expect(fmtMinutes(0)).toBe("—");
    expect(fmtDays(11.84)).toBe("12");
    expect(fmtDays(4.16)).toBe("4");
    expect(fmtDays(20.16)).toBe("20");
    expect(fmtDays(8.34)).toBe("8.5");
  });

  it("still renders a v1 snapshot (no description / dayMinutes)", async () => {
    const v1 = reportFixture(20);
    v1.snapshot.version = 1;
    for (const row of v1.snapshot.worksheet) {
      delete row.description;
      delete row.lateReason;
    }
    delete v1.snapshot.attendance.dayMinutes;
    const blob = await buildEmployeeReportPdf(v1, { includePrivateNotes: false, logoDataUrl: null, compress: false });
    expect((await pdfText(blob)).startsWith("%PDF")).toBe(true);
  });
});
