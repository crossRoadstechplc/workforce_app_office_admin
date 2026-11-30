"use client";
import { use, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, KeyRound, Pencil, UserX } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { employeeApi } from "@/features/employees/employee-api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { CopyValue } from "@/components/ui/copy-value";
import { TenantOpsGate } from "@/components/auth/role-gates";
import { EmployeeBrowseNav } from "@/components/employees/employee-browse-nav";
import { EmployeeFormDialog } from "@/components/employees/employee-form-dialog";
import { SupervisorSelect } from "@/components/employees/supervisor-select";
import { employeeName } from "@/lib/utils/format";
import { formatBirthMonthDay } from "@/lib/birth-date";
import { AnnualLeaveSummary } from "@/components/leave/annual-leave-summary";
import { EmployeeOpsHistory } from "@/components/employees/employee-ops-history";
import { EmergencyContactsPanel } from "@/components/employees/emergency-contacts-panel";
import { EmployeeReportDialog } from "@/components/employee-reports/employee-report-dialog";
import { EmployeeReportsPanel } from "@/components/employee-reports/employee-reports-panel";

export default function EmployeeDetailPage({ params }: { params: Promise<{ employeeId: string }> }) {
  return (
    <TenantOpsGate>
      <EmployeeDetailInner params={params} />
    </TenantOpsGate>
  );
}

function EmployeeDetailInner({ params }: { params: Promise<{ employeeId: string }> }) {
  const { employeeId } = use(params);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["employee", employeeId], queryFn: () => employeeApi.get(employeeId) });
  const leaveBalance = useQuery({
    queryKey: ["employee-leave-balance", employeeId],
    queryFn: () => employeeApi.leaveBalance(employeeId)
  });
  const [action, setAction] = useState<"status" | "password" | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const statusMut = useMutation({
    mutationFn: (reason: string) => employeeApi.changeStatus(employeeId, { employeeStatus: q.data?.status === "ACTIVE" ? "INACTIVE" : "ACTIVE", reason }),
    onSuccess: () => {
      toast.success("Employee status updated");
      setAction(null);
      qc.invalidateQueries({ queryKey: ["employee", employeeId] });
      qc.invalidateQueries({ queryKey: ["employees"] });
    }
  });
  const resetMut = useMutation({
    mutationFn: (reason: string) => employeeApi.resetPassword(employeeId, reason),
    onSuccess: (r) => {
      setResult(r.temporaryPassword);
      toast.success("Temporary password created");
    }
  });
  const supervisorMut = useMutation({
    mutationFn: (supervisorId: string) => employeeApi.update(employeeId, { supervisorId: supervisorId || null }),
    onSuccess: () => {
      toast.success("Supervisor updated");
      qc.invalidateQueries({ queryKey: ["employee", employeeId] });
    },
    onError: (e: Error) => toast.error(e.message)
  });

  if (q.isLoading) return <Skeleton className="h-[500px]" />;
  if (!q.data) return <p>Employee not found.</p>;
  const e = q.data;
  const supervisorName = e.supervisor ? employeeName(e.supervisor) : "";

  return (
    <>
      <EmployeeBrowseNav currentId={employeeId} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="grid size-14 place-items-center rounded-2xl bg-slate-900 text-lg font-bold text-white">
            {e.firstName[0]}
            {e.lastName[0]}
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold">
                {e.firstName} {e.lastName}
              </h1>
              <StatusBadge status={e.status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {e.employeeCode} · {e.jobTitle ?? "No job title"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="size-4" />
            Edit
          </Button>
          <Button variant="outline" asChild>
            <Link href={`/performance?employeeId=${e.id}`}>Evaluations</Link>
          </Button>
          <Button variant="outline" onClick={() => setReportOpen(true)}>
            <FileText className="size-4" />
            Report
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setResult(null);
              setAction("password");
            }}
          >
            <KeyRound className="size-4" />
            Reset password
          </Button>
          <Button variant={e.status === "ACTIVE" ? "danger" : "default"} onClick={() => setAction("status")}>
            <UserX className="size-4" />
            {e.status === "ACTIVE" ? "Deactivate" : "Activate"}
          </Button>
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle>Basic information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Info label="Birthday" value={formatBirthMonthDay(e.birthDate)} />
            <Info label="Department" value={e.department?.name} />
            <Info label="Evaluation template" value={e.evaluationTemplate?.name} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Info label="Email" value={e.user.email} />
            <Info label="Phone" value={e.phone} />
            <EmergencyContactsPanel employeeId={e.id} contacts={e.emergencyContacts ?? []} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Work assignment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Info label="Office" value={e.office?.name} />
            <Info label="Schedule" value={e.schedule?.name} />
            <Info label="Start date" value={e.employmentStartDate?.slice(0, 10)} />
            <Info label="Direct supervisor" value={supervisorName} />
            <SupervisorSelect
              value={e.supervisorId ?? ""}
              excludeId={e.id}
              onChange={(id) => supervisorMut.mutate(id)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Info label="User status" value={e.user.status} />
            <Info label="Password change" value={e.user.mustChangePassword ? "Required" : "Complete"} />
            <Info label="Last login" value={e.user.lastLoginAt ? new Date(e.user.lastLoginAt).toLocaleString() : "Never"} />
          </CardContent>
        </Card>
      </div>
      <EmployeeOpsHistory
        employeeId={employeeId}
        reports={<EmployeeReportsPanel employee={e} />}
        leave={
          <>
            {leaveBalance.isLoading ? <Skeleton className="h-40" /> : <AnnualLeaveSummary balance={leaveBalance.data} />}
            <LeaveAdjustForm
              busy={false}
              onSubmit={async (days, note) => {
                try {
                  await employeeApi.adjustLeaveBalance(employeeId, { days, note });
                  toast.success("Leave balance updated");
                  qc.invalidateQueries({ queryKey: ["employee-leave-balance", employeeId] });
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Could not adjust leave");
                }
              }}
            />
          </>
        }
      />
      <EmployeeFormDialog open={editOpen} onOpenChange={setEditOpen} employee={e} />
      <EmployeeReportDialog employee={e} open={reportOpen} onOpenChange={setReportOpen} />
      <Dialog open={!!action} onOpenChange={(v) => !v && setAction(null)}>
        <DialogContent>
          <DialogTitle>
            {action === "status" ? (e.status === "ACTIVE" ? "Deactivate employee" : "Activate employee") : "Reset temporary password"}
          </DialogTitle>
          <DialogDescription>
            {action === "password"
              ? "All active sessions will be revoked and the employee must change the new temporary password on next login."
              : "This action changes the employee's account access. A reason is required for the audit trail."}
          </DialogDescription>
          {result ? (
            <div className="mt-5 space-y-4">
              <CopyValue label="Employee code" value={e.employeeCode} />
              <CopyValue label="Temporary password" value={result} tone="amber" />
              <p className="text-xs text-slate-500">Share this password with the employee. They can change it after login. At least 6 characters - letters or numbers are fine.</p>
              <Button className="w-full" onClick={() => setAction(null)}>
                Done
              </Button>
            </div>
          ) : (
            <ReasonForm busy={statusMut.isPending || resetMut.isPending} onSubmit={(reason) => (action === "status" ? statusMut.mutate(reason) : resetMut.mutate(reason))} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-sm font-medium">{value || ""}</p>
    </div>
  );
}

function LeaveAdjustForm({ busy, onSubmit }: { busy: boolean; onSubmit: (days: number, note: string) => Promise<void> }) {
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="grid gap-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const n = Number(days);
        if (!Number.isFinite(n) || n === 0) return;
        setSaving(true);
        try {
          await onSubmit(n, note.trim());
          setDays("");
          setNote("");
        } finally {
          setSaving(false);
        }
      }}
    >
      <div>
        <Label htmlFor="leave-days">Adjust days</Label>
        <Input id="leave-days" className="mt-1.5" value={days} onChange={(e) => setDays(e.target.value)} placeholder="+2 or -1" />
      </div>
      <div>
        <Label htmlFor="leave-note">Reason</Label>
        <Input id="leave-note" className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} minLength={3} required placeholder="Correction note" />
      </div>
      <Button disabled={busy || saving || note.trim().length < 3}>Save</Button>
    </form>
  );
}

function ReasonForm({ busy, onSubmit }: { busy: boolean; onSubmit: (v: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="mt-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(reason);
      }}
    >
      <Label htmlFor="reason">Reason</Label>
      <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} required />
      <Button className="mt-4 w-full" disabled={busy}>
        {busy ? "Saving…" : "Confirm"}
      </Button>
    </form>
  );
}
