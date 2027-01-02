"use client";

import { createContext, useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { lostAnswer, RequestError } from "@/lib/client/workouts";
import { X } from "lucide-react";
import { useText } from "../language";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { Feedback } from "../ui/feedback";
import s from "./account.module.css";

export type SaveFailure = true | "uncertain" | "refused";

export function saveFailure(error: unknown): SaveFailure {
  if (lostAnswer(error)) return "uncertain";
  return error instanceof RequestError && !["failed", "network"].includes(error.code) ? "refused" : true;
}

type Notice = { person: string; group?: string; value: string; uncertain: boolean; refused?: boolean };

export function preferenceSaves(person: string) {
  const listeners = new Set<() => void>();
  const latest = new Map<string | undefined, object>();
  let notices: Notice[] = [];
  let review: { notice: Notice; destination: string } | undefined;

  function update(next: Notice[]) {
    notices = next;
    if (review && !next.includes(review.notice)) review = undefined;
    listeners.forEach(listener => listener());
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    snapshot: () => notices,
    clear() {
      latest.clear();
      update([]);
    },
    begin(value: string, group?: string, pinning = false) {
      if (!pinning && notices.some(n => n.group === group)) update(notices.filter(n => n.group !== group));
      const token = {};
      latest.set(group, token);
      return (failure?: SaveFailure) => {
        if (latest.get(group) !== token) return;
        latest.delete(group);
        const next = notices.filter(item => item.group !== group);
        if (failure) {
          next.push({ person, value, group, uncertain: failure === "uncertain", refused: failure === "refused" || undefined });
        }
        if (failure || next.length !== notices.length) update(next);
      };
    },
    dismiss(item: Notice) { update(notices.filter(n => n !== item)); },
    review(notice: Notice, destination: string) {
      if (notices.includes(notice) && (notice.group === undefined || notice.group === destination))
        review = { notice, destination };
    },
    take(viewer: string, destination: string, group?: string) {
      if (!review || review.destination !== destination || review.notice.person !== viewer || review.notice.group !== group) return;
      const { notice } = review;
      review = undefined;
      return notice;
    },
  };
}

const Saves = createContext<ReturnType<typeof preferenceSaves> | null>(null);
export const usePreferenceSaves = () => useContext(Saves);

export function PreferenceSaves({ person, children }: { person: string; children: ReactNode }) {
  const saves = useMemo(() => preferenceSaves(person), [person]);
  useLayoutEffect(() => {
    function logout(event: SubmitEvent) {
      if (event.target instanceof HTMLFormElement && event.target.getAttribute("action") === "/api/auth/logout") saves.clear();
    }
    document.addEventListener("submit", logout, true);
    return () => document.removeEventListener("submit", logout, true);
  }, [saves]);
  return <Saves value={saves}>{children}</Saves>;
}

export function useReview(person: string | undefined, destination: string, group: string | undefined,
  restore: (value: string) => void, retry: (value: string) => void) {
  const saves = usePreferenceSaves();
  const { t } = useText();
  const [draft, setDraft] = useState<Notice>();
  const open = useEffectEvent((item: Notice) => {
    setDraft(item);
    restore(item.value);
  });
  useLayoutEffect(() => {
    if (!person || !saves) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const item = saves.take(person, destination, group);
      if (item) open(item);
    });
    return () => { active = false; };
  }, [person, saves, destination, group]);
  const clear = () => setDraft(undefined);
  const active = draft && draft.person === person && draft.group === group && saves?.snapshot().includes(draft);
  const button = active && !draft.refused && <Button kind="quiet" onClick={() => {
    clear();
    retry(draft.value);
  }}>{t.retry}</Button>;
  return { active, clear, button, refused: active && draft.refused };
}

type Member = { id: string; left?: boolean };
type Destination = { viewer: Member; members: Member[]; group: string; page?: string };

export function visibleNotice(items: Notice[], { viewer, members, group, page }: Destination) {
  if (viewer.left || !members.some(m => m.id === viewer.id && !m.left)) return;
  return items.find(item => item.person === viewer.id && (item.group === undefined
    ? page !== "ajustes" : item.group === group && page !== "admin"));
}

type Props = Destination & {
  saves: ReturnType<typeof preferenceSaves>; content: RefObject<HTMLElement | null>;
};

export function SaveNotice({ saves, content, ...destination }: Props) {
  const items = useSyncExternalStore(saves.subscribe, saves.snapshot, saves.snapshot);
  const notice = visibleNotice(items, destination);
  return notice ? <NoticeSlot content={content} page={destination.page}>
    <NoticeRow saves={saves} notice={notice} group={destination.group} />
  </NoticeSlot> : null;
}

export function placeNotice(root: HTMLElement, slot: HTMLElement, page?: string) {
  const main = Array.from(root.querySelectorAll("main")).find(node => node.getClientRects().length);
  const title = main?.querySelector(page === "ajustes" ? "header" :
    ":scope > header, :scope > div:has(> h1, > header, > a h1), :scope > section > header");
  if (title) {
    if (title.nextSibling !== slot) title.after(slot);
  } else if ((main ?? root).firstChild !== slot) (main ?? root).prepend(slot);
}

function NoticeSlot({ content, page, children }: Pick<Props, "content" | "page"> & { children: ReactNode }) {
  const [slot] = useState(() => Object.assign(document.createElement("div"), { className: s.saveNotice }));
  useEffect(() => {
    const root = content.current;
    if (!root) return;
    const place = () => placeNotice(root, slot, page);
    place();
    const observer = new MutationObserver(place);
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); slot.remove(); };
  }, [content, page, slot]);
  return createPortal(children, slot);
}

export function NoticeRow({ saves, group, notice }: Pick<Props, "saves" | "group"> & { notice: Notice }) {
  const { t } = useText();
  const router = useRouter();
  function review() {
    saves.review(notice, group);
    const path = "/g/" + encodeURIComponent(group);
    router.push(path + (notice.group === undefined ? "/ajustes" : "/admin?view=people"));
  }
  return <>
    <Feedback role="status">{notice.uncertain ? t.camera.uncertain : notice.group === undefined ? t.person.unsavedName : t.person.unsavedLine}</Feedback>
    <Button kind="quiet" onClick={review}>{t.person.review}</Button>
    <IconButton icon={X} label={t.ui.close} onClick={() => saves.dismiss(notice)} />
  </>;
}
