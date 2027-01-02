import type { messageGroups } from "@/lib/domain/share";
import type { MessageStyle } from "@/lib/domain/types";

export type Preview = ReturnType<typeof messageGroups>[number];
export type Draft = MessageStyle & { manual?: boolean; saved: string; pinned: boolean; sentence: string };

export function messageDraft(group: Preview, previous?: Draft): Draft {
  const base = previous ?? { ...group.style, saved: group.style.line, sentence: group.sentence };
  if (previous?.manual && !group.once) {
    return { ...previous, pinned: !!previous.line && previous.line === previous.saved };
  }
  return { ...base, line: group.line, pinned: !group.fromNote && !!group.line };
}

function endpoint(group: string, post: string) {
  return "/api/groups/"+encodeURIComponent(group)+"/workouts/"+encodeURIComponent(post)+"/shares/message";
}

let pending = Promise.resolve();

export async function previews(group: string, post: string, signal: AbortSignal): Promise<Preview[]> {
  await pending;
  const response = await fetch(endpoint(group, post), { signal });
  if (!response.ok) throw new Error();
  return response.json();
}

export function persist(group: string, post: string, changes: Partial<MessageStyle>,
  failure: () => void, onSavedLine?: (line: string) => void) {
  pending = pending.then(async () => {
    const response = await fetch(endpoint(group, post), {
      method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    if (!response.ok) throw new Error();
    if (changes.line !== undefined) onSavedLine?.(changes.line);
  }).catch(failure);
  return pending;
}
