"use client";

import { createContext, useContext, useLayoutEffect, useRef, useReducer, type ComponentProps, type FocusEvent, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";
import { useText } from "@/components/language";
import { Button } from "./button";
import { IconButton } from "./icon-button";
import { pressedOutside, startPress } from "./press-outside";
import { useOverlayBack } from "./track-back";
import { useKeyboard } from "./use-keyboard";
import s from "./leave.module.css";

type Action = () => void;
type Question = { sample: string; run: Action };
export const LeaveContext = createContext<(run: Action, step?: boolean) => void>(run => run());
export const useLeave = () => useContext(LeaveContext);

export function LeaveButton({ onClick, ...props }: Omit<ComponentProps<typeof Button>, "onClick"> & { onClick: Action }) {
  const leave = useLeave();
  return <Button {...props} onClick={() => leave(onClick)} />;
}

export function pendingWork(root: HTMLElement) {
  if (root.querySelector('[data-hold="true"]')) return null;
  return root.querySelector<HTMLElement>("[data-leave]")?.dataset.leave;
}

export function remember(root: HTMLElement, last: HTMLElement | null) {
  const field = last && root.contains(last) ? last :
    root.querySelector<HTMLElement>("[data-write-first]") ??
    root.querySelector<HTMLElement>("textarea,input:not([type=hidden],[type=file])");
  const selection = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
    ? [field.selectionStart, field.selectionEnd, field.selectionDirection] as const : null;
  const positions = [root, ...root.querySelectorAll<HTMLElement>("*")]
    .filter(node => node.scrollTop || node.scrollLeft)
    .map(node => ({ node, top: node.scrollTop, left: node.scrollLeft }));
  return () => {
    field?.focus({ preventScroll: true });
    if (selection && selection[0] !== null && selection[1] !== null &&
      (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement))
      field.setSelectionRange(selection[0], selection[1], selection[2] ?? undefined);
    for (const { node, top, left } of positions) {
      node.scrollTop = top;
      node.scrollLeft = left;
    }
  };
}

export function useLeaveGuard(root: RefObject<HTMLElement | null>) {
  const [question, ask] = useReducer((_: Question | undefined, next: Question | undefined) => next, undefined);
  const field = useRef<HTMLElement | null>(null);
  const restore = useRef<Action | null>(null);
  useLayoutEffect(() => () => {
    field.current = null;
    restore.current = null;
    ask(undefined);
  }, []);
  function focus(event: FocusEvent) {
    if (event.target instanceof HTMLElement && event.target.matches("textarea,input")) field.current = event.target;
  }
  function stay() { ask(undefined); }
  function leave(run: Action, step = false) {
    if (question) return stay();
    const node = root.current;
    if (!node) return;
    const sample = pendingWork(node);
    if (sample === null) return;
    if (step || sample === undefined) return run();
    restore.current = remember(node, field.current);
    ask({ sample, run });
  }
  useLayoutEffect(() => {
    if (!question && restore.current) {
      restore.current();
      restore.current = null;
    }
  }, [question]);
  const prompt = question && <Question sample={question.sample} stay={stay} discard={() => {
    restore.current = null;
    ask(undefined);
    question.run();
  }} />;
  return { leave, focus, prompt, stay };
}

function Question({ sample, stay, discard }: { sample: string; stay: Action; discard: Action }) {
  const { t: { ui } } = useText();
  const ref = useRef<HTMLButtonElement>(null);
  const start = useRef<number | null>(null);
  useLayoutEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <section className={s.panel}>
    <div className={s.grab} onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = e.clientY;
    }} onPointerUp={e => {
      if (start.current !== null && e.clientY - start.current >= 64) stay();
      start.current = null;
    }} onLostPointerCapture={() => { start.current = null; }} />
    <div className={s.bar}>
      <h2>{ui.unsaved}</h2>
      <IconButton className={s.close} label={ui.close} icon={X} onClick={stay} />
    </div>
    <div className={s.scroll}><div className={s.sample}>{sample}</div></div>
    <footer>
      <Button ref={ref} onClick={stay}>{ui.stay}</Button>
      <Button kind="quiet" className={s.discard} onClick={discard}>{ui.discard}</Button>
    </footer>
  </section>;
}

function PageQuestion({ children, stay }: { children: ReactNode; stay: Action }) {
  const { t } = useText();
  const ref = useRef<HTMLDialogElement>(null);
  useKeyboard(ref);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[data-kind="primary"]')?.focus();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={s.question} aria-label={t.ui.unsaved}
    onPointerDown={startPress} onClick={e => { if (pressedOutside(e)) stay(); }}
    onKeyDown={e => {
      if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) stay();
    }}
    onCancel={e => { e.preventDefault(); stay(); }}>
    {children}
  </dialog>;
}

function usePageEscape(root: RefObject<HTMLElement | null>, onClose?: Action) {
  useLayoutEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.repeat || event.defaultPrevented || event.isComposing ||
        document.querySelector("dialog[open]")) return;
      event.preventDefault();
      const summary = root.current?.querySelector<HTMLElement>("details[open] > summary[data-escape-close]");
      if (summary) {
        summary.click();
        if (document.activeElement?.tagName !== "INPUT") summary.focus({ preventScroll: true });
        return;
      }
      if (onClose) onClose();
      else root.current?.querySelector<HTMLButtonElement>("[data-editor-back]")?.click();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [root, onClose]);
}

export function EscapePage({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  usePageEscape(root);
  return <div ref={root} style={{ display: "contents" }}>{children}</div>;
}

export function LeavePage({ children, onClose }: { children: ReactNode; onClose?: Action }) {
  const root = useRef<HTMLDivElement>(null);
  const guard = useLeaveGuard(root);
  useOverlayBack(() => { if (onClose) guard.leave(onClose); }, !!onClose);
  usePageEscape(root, onClose && (() => guard.leave(onClose)));
  return <LeaveContext value={guard.leave}>
    <div ref={root} style={{ display: "contents" }} onFocusCapture={guard.focus}>{children}</div>
    {guard.prompt && <PageQuestion stay={guard.stay}>{guard.prompt}</PageQuestion>}
  </LeaveContext>;
}
