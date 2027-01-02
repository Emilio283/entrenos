import type { Draft } from "./workouts";

const prefix = "entrenos:draft:";
const jpeg = "data:image/jpeg;base64,";
const pending = new Map<string, FileReader>();

export function draftKey(group: string, person: string) {
  return prefix + JSON.stringify([group, person]);
}

function clearPhoto(key: string) {
  pending.get(key)?.abort();
  pending.delete(key);
  sessionStorage.removeItem(key + ":photo");
}

const lifetime = 24 * 60 * 60 * 1000;
const starts = new WeakMap<Draft, number>();

function stored(key: string) {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function expired(start: number) {
  return !Number.isFinite(start) || start > Date.now() || Date.now() - start >= lifetime;
}

let timer: ReturnType<typeof setTimeout> | undefined;
const waiting = new Map<() => void, number>();

export function watchDraft(draft: Draft, drop: () => void) {
  const start = starts.get(draft);
  if (start === undefined) return;
  waiting.set(drop, start);
  prune();
  return () => {
    if (waiting.delete(drop)) prune();
  };
}

function remove(key: string) {
  clearPhoto(key);
  sessionStorage.removeItem(key);
}

function prune(all = false) {
  clearTimeout(timer);
  let next = Infinity;
  for (const [drop, start] of waiting) {
    if (all || expired(start)) {
      waiting.delete(drop);
      drop();
    } else next = Math.min(next, start + lifetime);
  }
  try {
    const keys = new Set<string>();
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(prefix)) keys.add(key.replace(/:photo$/, ""));
    }
    for (const key of keys) {
      const start = stored(key)?.start;
      if (all || expired(start)) remove(key);
      else next = Math.min(next, start + lifetime);
    }
  } catch {
    return;
  } finally {
    if (Number.isFinite(next)) timer = setTimeout(prune, Math.max(0, next - Date.now()));
  }
}

export function storeDraft(key: string, draft?: Draft, previous?: Draft): void {
  try {
    if (!draft) return remove(key);
    const { id, people, type, once, note, confirmed, attempt } = draft;
    const existing = stored(key);
    const first = previous?.id === id ? starts.get(previous) : undefined;
    const start = first ?? (existing?.id === id ? existing.start : Date.now());
    starts.set(draft, start);
    if (expired(start)) return remove(key);
    const photo = once ? null : draft.photo;
    const changed = !photo || photo !== previous?.photo || previous.once || previous.id !== id;
    if (changed) clearPhoto(key);
    sessionStorage.setItem(key, JSON.stringify({ start, id, people, type, once, note, confirmed, attempt, needsPhoto: attempt && (!!draft.photo || attempt.missingPhoto) }));
    if (!photo || !changed) return;
    const reader = new FileReader();
    pending.set(key, reader);
    reader.onloadend = () => {
      if (pending.get(key) !== reader) return;
      pending.delete(key);
      if (expired(start)) return storeDraft(key);
      if (typeof reader.result !== "string") return;
      try {
        sessionStorage.setItem(key + ":photo", reader.result);
      } catch {
        return;
      }
    };
    reader.readAsDataURL(photo);
  } catch {
    return;
  } finally {
    prune();
  }
}

export function readDraft(key: string): Draft | undefined {
  try {
    prune();
    const data = stored(key);
    if (!data || typeof data.id !== "string" || typeof data.type !== "string" ||
      typeof data.once !== "boolean" || !Array.isArray(data.people) ||
      !data.people.every((id: unknown) => typeof id === "string") ||
      (data.note !== undefined && typeof data.note !== "string")) return;
    const url = !data.once && sessionStorage.getItem(key + ":photo");
    const photo = url && url.startsWith(jpeg)
      ? new Blob([Uint8Array.from(atob(url.slice(jpeg.length)), c => c.charCodeAt(0))], { type: "image/jpeg" })
      : null;
    const { id, people, type, once, note, confirmed } = data;
    const draft: Draft = { id, people, type, once, note, confirmed, photo };
    if (data.attempt) draft.attempt = data.needsPhoto && !photo
      ? { ...data.attempt, missingPhoto: true } : data.attempt;
    starts.set(draft, data.start);
    return draft;
  } catch {
    return;
  }
}

export function clearDrafts() {
  for (const reader of pending.values()) reader.abort();
  pending.clear();
  prune(true);
}

if (typeof document !== "undefined") {
  prune();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") prune();
  });
  document.addEventListener("submit", event => {
    if (event.target instanceof HTMLFormElement && event.target.getAttribute("action") === "/api/auth/logout") clearDrafts();
  }, true);
}
