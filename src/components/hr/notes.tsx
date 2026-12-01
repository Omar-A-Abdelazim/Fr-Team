"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/firebase/auth-context";
import { addHrNote, deleteHrNote, useHrNotes } from "@/lib/firebase/data";

/** Private notes about one member. Only HR and the admins with HR view can read or write them. */
export function HrNotes({
  memberId,
  memberName,
}: {
  memberId: string;
  memberName: string;
}) {
  const { profile } = useAuth();
  const notes = useHrNotes(memberId);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!profile || !text.trim()) return;
    setSaving(true);
    try {
      await addHrNote(memberId, text, { id: profile.id, name: profile.name });
      setText("");
      toast.success("Note saved");
    } catch {
      toast.error("Couldn't save the note", {
        description: "Check your connection and try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await deleteHrNote(id);
      toast.success("Note deleted");
    } catch {
      toast.error("Couldn't delete the note");
    }
  }

  return (
    <section
      aria-labelledby="notes-h"
      className="rounded-3xl border border-line bg-raised p-5"
    >
      <h2 id="notes-h" className="font-display text-lg font-semibold">
        HR notes
      </h2>
      <p className="mt-1 text-sm text-muted">
        Only HR and the admins with HR view can see these.{" "}
        {memberName.split(" ")[0]} can&apos;t.
      </p>
      <label htmlFor="note" className="mt-4 block text-sm font-medium">
        Add a note
      </label>
      <textarea
        id="note"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={2000}
        rows={3}
        placeholder="Feedback, a check-in, a warning, a shout-out"
        className="mt-1.5 w-full rounded-xl border border-line bg-raised px-3 py-2 text-base"
      />
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || !text.trim()}
          className="h-10 rounded-full bg-sky px-5 text-sm font-semibold text-[#071a33] disabled:opacity-40"
        >
          {saving ? "Saving" : "Save note"}
        </button>
      </div>
      <ul className="mt-4 space-y-3">
        {notes.map((n) => (
          <li key={n.id} className="rounded-2xl border border-line p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs text-muted">
                {n.authorName || "HR"} ·{" "}
                {new Date(n.createdAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
              {(n.authorId === profile?.id || profile?.role === "admin") && (
                <button
                  type="button"
                  onClick={() => void remove(n.id)}
                  aria-label="Delete note"
                  title="Delete note"
                  className="grid size-9 place-items-center rounded-full text-muted hover:bg-fg/5 hover:text-coral"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm">{n.text}</p>
          </li>
        ))}
        {notes.length === 0 && (
          <li className="text-sm text-muted">No notes yet.</li>
        )}
      </ul>
    </section>
  );
}
