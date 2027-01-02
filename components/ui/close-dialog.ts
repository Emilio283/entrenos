import styles from "./close-dialog.module.css";

export function trackInput(page: Document) {
  function mark(pointer: boolean) {
    page.body.classList.toggle(styles.pointer, pointer);
    page.body.classList.toggle(styles.keyboard, !pointer);
  }
  page.addEventListener("pointerdown", () => mark(true), true);
  page.addEventListener("keydown", event => {
    if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing) mark(false);
  }, true);
}

if (typeof document !== "undefined") trackInput(document);

export function closeDialog(dialog: Pick<HTMLDialogElement, "close">, anchor?: Pick<HTMLElement, "focus" | "isConnected"> | null) {
  dialog.close();
  restoreFocus(anchor);
}

export function restoreFocus(anchor?: Pick<HTMLElement, "focus" | "isConnected"> | null) {
  if (anchor?.isConnected) anchor.focus({ preventScroll: true });
  const target = typeof document !== "undefined" && document.activeElement;
  if (!target || target === document.body) return;
  target.classList.add(styles.returned);
  target.addEventListener("blur", () => target.classList.remove(styles.returned), { once: true });
}
