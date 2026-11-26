"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { employeeApi } from "@/features/employees/employee-api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { EmployeeNote } from "@/types/employee";

type Draft = { noteDate: string; title: string; description: string };

/** Today's date in the admin's local timezone, as YYYY-MM-DD. */
export function todayNoteDateKey() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mm}-${dd}`;
}

const draftFrom = (note?: EmployeeNote | null): Draft =>
  note
    ? { noteDate: note.noteDate, title: note.title ?? "", description: note.description }
    : { noteDate: todayNoteDateKey(), title: "", description: "" };

/**
 * Add / edit a private note. Pass `note` to edit; omit it to add.
 * Shared by the employee table (quick add) and the employee history panel.
 */
export function EmployeeNoteDialog({
  employeeId,
  employeeName,
  note,
  open,
  onOpenChange,
  onSaved
}: {
  employeeId: string;
  employeeName?: string;
  note?: EmployeeNote | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (note: EmployeeNote, created: boolean) => void;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(note));
  const editing = Boolean(note);

  // Reset the form each time the dialog opens (fresh "today" date for new notes).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setDraft(draftFrom(note));
  }, [open, note]);

  const save = useMutation({
    mutationFn: async () => {
      if (!draft.description.trim()) throw new Error("Note is required");
      const payload = {
        noteDate: draft.noteDate || todayNoteDateKey(),
        title: draft.title.trim() || null,
        description: draft.description.trim()
      };
      return note ? employeeApi.updateNote(employeeId, note.id, payload) : employeeApi.createNote(employeeId, payload);
    },
    onSuccess: (saved) => {
      toast.success(editing ? "Note updated" : employeeName ? `Note added for ${employeeName}` : "Note added");
      onOpenChange(false);
      void qc.invalidateQueries({ queryKey: ["employee-notes", employeeId] });
      onSaved?.(saved, !editing);
    },
    onError: (e: Error) => toast.error(e.message)
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>
          {editing ? "Edit note" : "Add note"}
          {employeeName ? <span className="font-normal text-slate-500"> · {employeeName}</span> : null}
        </DialogTitle>
        <DialogDescription>Private to you. Other admins cannot see this note.</DialogDescription>
        <form
          className="mt-4 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div>
            <Label>Date</Label>
            <Input type="date" value={draft.noteDate} onChange={(e) => setDraft((d) => ({ ...d, noteDate: e.target.value }))} required />
          </div>
          <div>
            <Label>Title (optional)</Label>
            <Input
              value={draft.title}
              maxLength={150}
              placeholder="e.g. Performance check-in"
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            />
          </div>
          <div>
            <Label>Note</Label>
            <Textarea
              value={draft.description}
              maxLength={5000}
              rows={6}
              placeholder="Write your note…"
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
