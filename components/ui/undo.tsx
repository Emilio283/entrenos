"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useText } from "@/components/language";
import styles from "./controls.module.css";

type Offer = (text: string, undo?: () => void | Promise<void>) => void;
type Notice = { id: number; text: string; undo?: Parameters<Offer>[1]; expires: number };

const Context = createContext<Offer>(() => {});
const expiry = () => Date.now() + 6000;

export function remaining(queue: Notice[], now: number) {
  return queue.filter(item => item.expires > now);
}

export function UndoProvider({ children }: { children: ReactNode }) {
  const { t } = useText();
  const [queue, setQueue] = useState<Notice[]>([]);
  const [host, setHost] = useState<Element>();
  const sequence = useRef(0);
  const offer = useCallback<Offer>((text, undo) => {
    const notice = { text, undo, id: ++sequence.current, expires: expiry() };
    setQueue(items => [...items, notice]);
  }, []);

  const next = Math.min(...queue.map(item => item.expires));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setQueue(items => remaining(items, now));
    }, next - Date.now());
    return () => window.clearTimeout(timer);
  }, [next]);

  const visible = queue.length > 0;
  useEffect(() => {
    if (!visible) return;
    function locate() {
      setHost(Array.from(document.querySelectorAll("dialog:modal")).at(-1) ?? document.body);
    }
    locate();
    const observer = new MutationObserver(locate);
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [visible]);

  async function apply({ id, undo }: Notice) {
    if (!undo) return;
    function update(changes: Partial<Notice>) {
      setQueue(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
    }
    update({ expires: Infinity });
    try {
      await undo();
      setQueue(items => items.filter(item => item.id !== id));
    } catch {
      update({ text: t.ui.failed, undo: undefined, expires: expiry() });
    }
  }

  return (
    <Context value={offer}>
      {children}
      {visible && host && createPortal(
        <div className={styles.queue} role="status" onClick={event => event.stopPropagation()}>
          {queue.map(item => (
            <div className={styles.toast} key={item.id}>
              {item.text}
              {item.undo && (
                <button data-press="" className={styles.undo} disabled={item.expires === Infinity}
                  type="button" onClick={() => apply(item)}>
                  {t.ui.undo}
                </button>
              )}
            </div>
          ))}
        </div>, host)}
    </Context>
  );
}

export const useUndo = () => useContext(Context);
