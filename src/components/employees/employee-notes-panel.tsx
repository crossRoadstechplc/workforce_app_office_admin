"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { employeeApi } from "@/features/employees/employee-api";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { TablePagination } from "@/components/ui/table-pagination";
import { EmployeeNoteDialog } from "@/components/employees/employee-note-dialog";
import type { EmployeeNote } from "@/types/employee";

const PAGE_SIZE = 10;

/** Formats a YYYY-MM-DD key without timezone shifting. */
function formatNoteDate(key: string) {
  return new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "2-digit", timeZone: "UTC" }).format(
    new Date(`${key}T00:00:00Z`)
  );
}

export function EmployeeNotesPanel({ employeeId }: { employeeId: string }) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeNote | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const notes = useQuery({
    queryKey: ["employee-notes", employeeId, page],
    queryFn: () => employeeApi.listNotes(employeeId, page, PAGE_SIZE)
  });

  const remove = useMutation({
    mutationFn: (noteId: string) => employeeApi.deleteNote(employeeId, noteId),
    onSuccess: () => {
      toast.success("Note deleted");
      void qc.invalidateQueries({ queryKey: ["employee-notes", employeeId] });
    },
    onError: (e: Error) => toast.error(e.message)
  });

  const items = notes.data?.items ?? [];
  const total = notes.data?.meta.total ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-sm text-slate-500">
          <Lock className="size-4" />
          Only you can see these notes.
        </p>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          <Plus className="size-4" />
          Add note
        </Button>
      </div>

      {notes.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : notes.isError ? (
        <ErrorState />
      ) : items.length === 0 ? (
        <EmptyState title="No notes yet" description="Add your first private note about this employee." />
      ) : (
        <div className="space-y-2">
          {items.map((note) => {
            const isExpanded = expanded[note.id];
            const isLong = note.description.length > 240 || note.description.split("\n").length > 3;
            return (
              <div key={note.id} className="rounded-lg border bg-slate-50 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-500">{formatNoteDate(note.noteDate)}</p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                      {note.title || <span className="font-normal italic text-slate-400">Untitled</span>}
                    </p>
                    <p className={`mt-1 whitespace-pre-wrap break-words text-sm text-slate-700 ${isExpanded ? "" : "line-clamp-3"}`}>
                      {note.description}
                    </p>
                    {isLong ? (
                      <button
                        type="button"
                        className="mt-1 text-xs font-medium text-blue-600 hover:underline"
                        onClick={() => setExpanded((current) => ({ ...current, [note.id]: !isExpanded }))}
                      >
                        {isExpanded ? "Show less" : "Show more"}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 px-0"
                      aria-label="Edit note"
                      onClick={() => {
                        setEditing(note);
                        setOpen(true);
                      }}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 px-0"
                      aria-label="Delete note"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (confirm("Delete this note? This cannot be undone.")) remove.mutate(note.id);
                      }}
                    >
                      <Trash2 className="size-4 text-rose-600" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {total > PAGE_SIZE ? <TablePagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} noun="notes" /> : null}

      <EmployeeNoteDialog
        employeeId={employeeId}
        note={editing}
        open={open}
        onOpenChange={setOpen}
        onSaved={(_saved, created) => {
          if (created) setPage(1);
        }}
      />
    </div>
  );
}
