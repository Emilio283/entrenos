import { useState } from "react";
import type { Draft, Preview } from "./draft";

export function useSteps() {
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState(new Map<string, Partial<Draft>>());
  function draft(group: Preview): Draft {
    return { ...group.style, pinned: !!group.style.line, sentence: group.sentence, ...edits.get(group.id) };
  }
  function edit(group: Preview, changes: Partial<Draft>) {
    const patch = "line" in changes ? { ...changes, pinned: false } : changes;
    setEdits(previous => new Map(previous).set(group.id, { ...previous.get(group.id), ...patch }));
  }
  return { open, enter: () => setOpen(true), back: () => setOpen(false), draft, edit };
}

export function savedChanges(changes: Partial<Draft>, line: string) {
  if ("pinned" in changes) return { line: changes.pinned ? line : "" };
  if ("photo" in changes || "list" in changes) return { photo: changes.photo, list: changes.list };
}
