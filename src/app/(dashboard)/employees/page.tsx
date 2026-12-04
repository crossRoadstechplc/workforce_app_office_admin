"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, ListChecks, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { employeeApi } from "@/features/employees/employee-api";
import { inviteApi, type InviteRecord } from "@/features/invites/invite-api";
import { PageHeader } from "@/components/layout/page-header";
import { CreateEmployeeDialog } from "@/components/employees/create-employee-dialog";
import { EmployeeFormDialog } from "@/components/employees/employee-form-dialog";
import { EditEmployeeInviteDialog } from "@/components/invites/edit-employee-invite-dialog";
import { EmployeeTable, type EmployeeTableSelection } from "@/components/employees/employee-table";
import { BulkEmployeeReportDialog, type BulkReportEmployee } from "@/components/employee-reports/bulk-employee-report-dialog";
import { OfficeFilter } from "@/components/ops/office-filter";
import { Card } from "@/components/ui/card";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { TenantOpsGate } from "@/components/auth/role-gates";
import { useAuth } from "@/features/auth/auth-provider";
import type { Employee } from "@/types/employee";

export default function EmployeesPage() {
  return (
    <TenantOpsGate>
      <EmployeesPageInner />
    </TenantOpsGate>
  );
}

function EmployeesPageInner() {
  const { isOfficeAdmin, user } = useAuth();
  const qc = useQueryClient();
  const showOfficeFilter = !isOfficeAdmin;
  const officeLabel = user?.offices?.map((o) => o.name).join(", ");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [officeId, setOfficeId] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editingInvite, setEditingInvite] = useState<InviteRecord | null>(null);
  const deferred = useDeferredValue(search);
  const [selected, setSelected] = useState<Map<string, BulkReportEmployee>>(() => new Map());
  const [selectingAll, setSelectingAll] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);

  const toBulk = (e: Employee): BulkReportEmployee => ({ id: e.id, name: `${e.firstName} ${e.lastName}`, code: e.employeeCode });
  const updateSelected = (fn: (next: Map<string, BulkReportEmployee>) => void) =>
    setSelected((current) => {
      const next = new Map(current);
      fn(next);
      return next;
    });
  const selection: EmployeeTableSelection = useMemo(
    () => ({
      isSelected: (id) => selected.has(id),
      onToggle: (e, checked) => updateSelected((m) => (checked ? m.set(e.id, toBulk(e)) : m.delete(e.id))),
      onTogglePage: (rows, checked) => updateSelected((m) => rows.forEach((e) => (checked ? m.set(e.id, toBulk(e)) : m.delete(e.id))))
    }),
    [selected]
  );

  /** Adds every employee matching the current filters (all pages) to the selection. */
  const selectAllMatching = async () => {
    setSelectingAll(true);
    try {
      const all: Employee[] = [];
      for (let p = 1; ; p++) {
        const params = new URLSearchParams({ page: String(p), pageSize: "100" });
        if (deferred) params.set("search", deferred);
        if (status) params.set("status", status);
        if (officeId) params.set("officeId", officeId);
        const res = (await employeeApi.list(params)) as { items: Employee[]; meta: { totalPages: number } };
        all.push(...res.items);
        if (p >= res.meta.totalPages || res.items.length === 0) break;
      }
      updateSelected((m) => all.forEach((e) => m.set(e.id, toBulk(e))));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load all employees");
    } finally {
      setSelectingAll(false);
    }
  };

  const query = useQuery({
    queryKey: ["employees", page, deferred, status, officeId],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (deferred) p.set("search", deferred);
      if (status) p.set("status", status);
      if (officeId) p.set("officeId", officeId);
      return employeeApi.list(p);
    }
  });

  const invitesQ = useQuery({
    queryKey: ["employee-invites"],
    queryFn: () => inviteApi.list(new URLSearchParams({ type: "EMPLOYEE", status: "PENDING", page: "1", pageSize: "20" }))
  });

  const resend = useMutation({
    mutationFn: (id: string) => inviteApi.resend(id),
    onSuccess: (r) => {
      toast.success(r.emailSent ? "Invite email resent" : r.emailError ?? "Invite saved, but the email was not sent");
      void qc.invalidateQueries({ queryKey: ["employee-invites"] });
    },
    onError: (e: Error) => toast.error(e.message)
  });

  const cancelInvite = useMutation({
    mutationFn: (id: string) => inviteApi.cancel(id),
    onSuccess: () => {
      toast.success("Invite cancelled");
      void qc.invalidateQueries({ queryKey: ["employee-invites"] });
    },
    onError: (e: Error) => toast.error(e.message)
  });

  const data = query.data as { items: Employee[]; meta: { total: number; totalPages: number } } | undefined;
  /** Every employee on this page is selected and the selection covers the whole filtered list. */
  const allMatchingSelected =
    !!data && data.meta.total > 0 && data.items.every((e) => selected.has(e.id)) && selected.size >= data.meta.total;
  const pendingInvites = (invitesQ.data?.items ?? []) as InviteRecord[];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isOfficeAdmin ? "Employees in my offices" : "Employees"}
        description={
          isOfficeAdmin
            ? `Register and manage employees in ${officeLabel ?? "your assigned offices"}.`
            : "Register employees, manage access, and review workforce assignments."
        }
        action={<CreateEmployeeDialog />}
      />
      <EmployeeFormDialog
        open={editOpen}
        onOpenChange={(v) => {
          setEditOpen(v);
          if (!v) setEditing(null);
        }}
        employee={editing}
      />
      <EditEmployeeInviteDialog
        invite={editingInvite}
        open={!!editingInvite}
        onOpenChange={(v) => {
          if (!v) setEditingInvite(null);
        }}
      />
      {pendingInvites.length > 0 && (
        <Card className="p-4">
          <p className="text-sm font-medium">Pending employee invites</p>
          <ul className="mt-3 space-y-2">
            {pendingInvites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-medium">{invite.email}</span>
                  {invite.office?.name ? <span className="text-slate-500"> · {invite.office.name}</span> : null}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditingInvite(invite)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate(invite.id)}>
                    Resend
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:text-red-700"
                    disabled={cancelInvite.isPending}
                    onClick={() => {
                      if (window.confirm(`Cancel the invite for ${invite.email}? The link will stop working.`)) {
                        cancelInvite.mutate(invite.id);
                      }
                    }}
                  >
                    Cancel invite
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <FilterBar className="rounded-none border-0 border-b shadow-none">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search name, code, or email"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="TERMINATED">Terminated</option>
          </select>
          <OfficeFilter
            visible={showOfficeFilter}
            value={officeId}
            onChange={(id) => {
              setOfficeId(id);
              setPage(1);
            }}
          />
          {data && data.meta.total > 0 ? (
            allMatchingSelected ? (
              <Button type="button" variant="outline" className="shrink-0" onClick={() => setSelected(new Map())}>
                <X className="size-4" />
                Clear selection
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                disabled={selectingAll}
                title="Select every employee matching the current filters (all pages) to generate reports"
                onClick={() => void selectAllMatching()}
              >
                {selectingAll ? <Loader2 className="size-4 animate-spin" /> : <ListChecks className="size-4" />}
                Select all ({data.meta.total})
              </Button>
            )
          ) : null}
        </FilterBar>
        {query.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : data?.items.length ? (
          <>
            {data.items.length > 0 && data.items.every((e) => selected.has(e.id)) && selected.size < data.meta.total ? (
              <div className="flex flex-wrap items-center justify-center gap-2 border-b bg-blue-50/70 px-4 py-2 text-sm text-slate-700">
                <span>
                  All {data.items.length} on this page are selected ({selected.size} total).
                </span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline disabled:opacity-60"
                  disabled={selectingAll}
                  onClick={() => void selectAllMatching()}
                >
                  {selectingAll ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  Select all {data.meta.total} matching employees
                </button>
              </div>
            ) : null}
            <EmployeeTable
              selection={selection}
              data={data.items}
              onEdit={(employee) => {
                setEditing(employee);
                setEditOpen(true);
              }}
            />
            <div className="flex items-center justify-between border-t p-4 text-sm">
              <p className="text-slate-500">{data.meta.total} employees</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState title="No employees found" description="Adjust your filters or register the first employee." />
        )}
      </Card>
      {selected.size > 0 ? (
        <div className="sticky bottom-4 z-30 mx-auto flex w-fit max-w-full flex-wrap items-center gap-3 rounded-2xl border bg-slate-900 px-4 py-2.5 text-sm text-white shadow-xl">
          <span className="font-semibold">{selected.size} selected</span>
          <span className="h-4 w-px bg-white/20" />
          <Button size="sm" className="bg-white text-slate-900 hover:bg-slate-100" onClick={() => setBulkOpen(true)}>
            <FileText className="size-4" />
            Generate reports
          </Button>
          <Button size="sm" variant="ghost" className="text-white hover:bg-white/10" onClick={() => setSelected(new Map())}>
            <X className="size-4" />
            Clear
          </Button>
        </div>
      ) : null}
      <BulkEmployeeReportDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        employees={[...selected.values()]}
        onRemove={(id) => updateSelected((m) => m.delete(id))}
        onFinished={(sentIds) => updateSelected((m) => sentIds.forEach((id) => m.delete(id)))}
      />
    </div>
  );
}
