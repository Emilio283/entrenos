"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useText } from "@/components/language";
import styles from "./controls.module.css";

type Offer = (text: string, undo: () => void | Promise<void>) => void;
type Notice = { text: string; undo?: Parameters<Offer>[1]; pending?: boolean };

const Context = createContext<Offer>(() => {});

export function UndoProvider({ children }: { children: ReactNode }) {
  const { t } = useText();
  const [notice, setNotice] = useState<Notice>();
  const [host, setHost] = useState<Element>();
  const offer = useCallback<Offer>((text, undo) => setNotice({ text, undo }), []);

  useEffect(() => {
    if (!notice || notice.pending) return;
    const timeout = window.setTimeout(() => setNotice(undefined), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!notice) return;
    function locate() {
      setHost(Array.from(document.querySelectorAll("dialog:modal")).at(-1) ?? document.body);
    }
    locate();
    const observer = new MutationObserver(locate);
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [notice]);

  async function apply() {
    if (!notice?.undo || notice.pending) return;
    const pending = { ...notice, pending: true };
    setNotice(pending);
    try {
      await notice.undo();
      setNotice(current => current === pending ? undefined : current);
    } catch {
      setNotice(current => current === pending ? { text: t.ui.failed } : current);
    }
  }

  return (
    <Context value={offer}>
      {children}
      {notice && host && createPortal(
        <div className={styles.toast} role="status" onClick={event => event.stopPropagation()}>
          {notice.text}
          {notice.undo && (
            <button className={styles.undo} disabled={notice.pending} type="button" onClick={apply}>
              {t.ui.undo}
            </button>
          )}
        </div>, host)}
    </Context>
  );
}

export const useUndo = () => useContext(Context);
