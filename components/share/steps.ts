import { useState } from "react";
import { messageDraft, type Draft, type Preview } from "./draft";

export function useSteps() {
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState(new Map<string, Partial<Draft>>());
  function draft(group: Preview): Draft {
    const base = messageDraft(group);
    return messageDraft(group, { ...base, ...edits.get(group.id) });
  }
  function edit(group: Preview, changes: Partial<Draft>) {
    const patch = { ...changes };
    if ("line" in changes) Object.assign(patch, { pinned: false, manual: true });
    if ("pinned" in changes) Object.assign(patch, { saved: changes.pinned ? draft(group).line : "", manual: true });
    setEdits(previous => new Map(previous).set(group.id, { ...previous.get(group.id), ...patch }));
  }
  const edited = [...edits.values()].some(changes => "line" in changes || "sentence" in changes);
  return { open, edited, enter: () => setOpen(true), back: () => setOpen(false), draft, edit };
}

export function savedChanges(changes: Partial<Draft>, line: string) {
  if ("pinned" in changes) return { line: changes.pinned ? line : "" };
  if ("photo" in changes || "list" in changes) return { photo: changes.photo, list: changes.list };
}
