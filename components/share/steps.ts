import { useState } from "react";
import { messageDraft, type Draft, type Preview } from "./draft";

export function useSteps() {
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState(new Map<string, Partial<Draft>>());
  const [sent, markSent] = useState(new Map<string, Draft>());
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
  function unsaved(groups: Preview[]) {
    for (const group of groups) {
      const current = draft(group);
      const last = sent.get(group.id);
      if (current.sentence !== group.sentence && current.sentence !== last?.sentence)
        return current.sentence.trim() || group.name;
      if (!current.pinned && current.line !== group.line && current.line !== last?.line)
        return current.line.trim() || group.name;
    }
  }
  const delivered = (id: string, value: Draft) => markSent(previous => new Map(previous).set(id, value));
  return { open, unsaved, delivered, enter: () => setOpen(true), back: () => setOpen(false), draft, edit };
}

export function savedChanges(changes: Partial<Draft>, line: string) {
  if ("pinned" in changes) return { line: changes.pinned ? line : "" };
  if ("photo" in changes || "list" in changes) return { photo: changes.photo, list: changes.list };
}
