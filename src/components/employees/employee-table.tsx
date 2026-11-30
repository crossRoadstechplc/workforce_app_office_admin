"use client";

import { useState } from "react";
import Link from "next/link";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { FileText, MoreHorizontal, NotebookPen } from "lucide-react";
import type { Employee } from "@/types/employee";
import { StatusBadge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableHead, TableRow, Td, Th } from "@/components/ui/table-shell";
import { EmployeeNoteDialog } from "@/components/employees/employee-note-dialog";
import { EmployeeReportDialog } from "@/components/employee-reports/employee-report-dialog";
import { cn } from "@/lib/utils/cn";

/** Row selection owned by the parent so it survives paging. */
export type EmployeeTableSelection = {
  isSelected: (id: string) => boolean;
  onToggle: (employee: Employee, checked: boolean) => void;
  onTogglePage: (rows: Employee[], checked: boolean) => void;
};

export function EmployeeTable({
  data,
  onEdit,
  selection
}: {
  data: Employee[];
  onEdit?: (employee: Employee) => void;
  selection?: EmployeeTableSelection;
}) {
  const [noteFor, setNoteFor] = useState<Employee | null>(null);
  const [reportFor, setReportFor] = useState<Employee | null>(null);
  const table = useReactTable({
    data,
    columns: buildColumns({ onEdit, onAddNote: setNoteFor, onReport: setReportFor, selection, rows: data }),
    getCoreRowModel: getCoreRowModel()
  });
  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[960px]">
        <TableHead>
          {table.getHeaderGroups().map((h) => (
            <tr key={h.id}>
              {h.headers.map((x) => (
                <Th key={x.id} className={x.column.id === "select" ? "w-10 pr-0" : undefined}>
                  {flexRender(x.column.columnDef.header, x.getContext())}
                </Th>
              ))}
            </tr>
          ))}
        </TableHead>
        <TableBody>
          {table.getRowModel().rows.map((r) => (
            <TableRow key={r.id} className={cn(selection?.isSelected(r.original.id) && "bg-blue-50/60 hover:bg-blue-50")}>
              {r.getVisibleCells().map((c) => (
                <Td key={c.id} className={c.column.id === "select" ? "w-10 pr-0" : undefined}>
                  {flexRender(c.column.columnDef.cell, c.getContext())}
                </Td>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {noteFor ? (
        <EmployeeNoteDialog
          employeeId={noteFor.id}
          employeeName={`${noteFor.firstName} ${noteFor.lastName}`}
          open
          onOpenChange={(open) => {
            if (!open) setNoteFor(null);
          }}
        />
      ) : null}
      {reportFor ? (
        <EmployeeReportDialog
          employee={reportFor}
          open
          onOpenChange={(open) => {
            if (!open) setReportFor(null);
          }}
        />
      ) : null}
    </div>
  );
}

function buildColumns({
  onEdit,
  onAddNote,
  onReport,
  selection,
  rows
}: {
  onEdit?: (employee: Employee) => void;
  onAddNote: (employee: Employee) => void;
  onReport: (employee: Employee) => void;
  selection?: EmployeeTableSelection;
  rows: Employee[];
}): ColumnDef<Employee>[] {
  const selectedOnPage = selection ? rows.filter((r) => selection.isSelected(r.id)).length : 0;
  const selectColumn: ColumnDef<Employee>[] = selection
    ? [
        {
          id: "select",
          header: () => (
            <Checkbox
              aria-label="Select all employees on this page"
              checked={rows.length > 0 && selectedOnPage === rows.length}
              indeterminate={selectedOnPage > 0 && selectedOnPage < rows.length}
              onChange={(e) => selection.onTogglePage(rows, e.target.checked)}
            />
          ),
          cell: ({ row }) => (
            <Checkbox
              aria-label={`Select ${row.original.firstName} ${row.original.lastName}`}
              checked={selection.isSelected(row.original.id)}
              onChange={(e) => selection.onToggle(row.original, e.target.checked)}
            />
          )
        }
      ]
    : [];

  return [
    ...selectColumn,
    {
      header: "Employee",
      cell: ({ row }) => (
        <div>
          <Link className="font-semibold text-slate-950 hover:text-blue-600" href={`/employees/${row.original.id}`}>
            {row.original.firstName} {row.original.lastName}
          </Link>
          <p className="text-xs text-slate-500">
            {row.original.employeeCode} · {row.original.user.email}
          </p>
        </div>
      )
    },
    { header: "Job title", accessorFn: (r) => r.jobTitle?.trim() || "" },
    { header: "Department", accessorFn: (r) => r.department?.name ?? "" },
    { header: "Office", accessorFn: (r) => r.office?.name ?? "Unassigned" },
    { header: "Schedule", accessorFn: (r) => r.schedule?.name ?? "Unassigned" },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      id: "actions",
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 px-0"
            title="Generate report"
            aria-label={`Generate report for ${row.original.firstName}`}
            onClick={() => onReport(row.original)}
          >
            <FileText className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 px-0"
            title="Add private note"
            aria-label={`Add private note for ${row.original.firstName}`}
            onClick={() => onAddNote(row.original)}
          >
            <NotebookPen className="size-4" />
          </Button>
          <Dropdown>
            <DropdownTrigger asChild>
              <Button variant="ghost" size="sm" aria-label={`Actions for ${row.original.firstName}`}>
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownTrigger>
            <DropdownContent align="end">
              <DropdownItem asChild>
                <Link href={`/employees/${row.original.id}`}>View employee</Link>
              </DropdownItem>
              <DropdownItem onClick={() => onReport(row.original)}>Generate report</DropdownItem>
              {onEdit ? <DropdownItem onClick={() => onEdit(row.original)}>Edit employee</DropdownItem> : null}
            </DropdownContent>
          </Dropdown>
        </div>
      )
    }
  ];
}
