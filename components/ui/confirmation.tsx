"use client";

import { Feedback } from "@/components/ui/feedback";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useText } from "@/components/language";
import { useSheetClosing } from "./sheet";
import { Button } from "./button";
import { submitOnce, useDisclosure } from "./disclosure";
import styles from "./confirmation.module.css";

export type ConfirmationProps = {
  title: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  danger?: boolean;
  disabled?: boolean;
  busyLabel?: string;
  error?: string;
  failure?: string;
  helper?: string;
  children?: ReactNode;
  returnFocus?: RefObject<HTMLElement | null>;
};

export function Confirmation(props: ConfirmationProps) {
  const { t } = useText();
  const [failed, setFailed] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const closing = useSheetClosing();
  const error = props.error || (failed && (props.failure || t.saveFailed));
  const busy = pending || !!props.busyLabel;

  function cancel() {
    if (lock.current || busy) return false;
    props.onCancel();
  }
  useDisclosure(!closing, panel, props.returnFocus, cancel);

  useLayoutEffect(() => {
    const node = panel.current!;
    node.querySelector<HTMLElement>("input:enabled:not([type=hidden]), select:enabled, textarea:enabled, button:enabled")
      ?.focus({ preventScroll: true });
    node.scrollIntoView({ block: "nearest" });
  }, []);

  async function commit() {
    if (closing || busy || props.disabled || lock.current) return;
    setPending(true);
    setFailed(false);
    setFailed(!await submitOnce(lock, props.onConfirm));
    setPending(false);
  }

  return (
    <div className={styles.card} ref={panel} role="group" aria-label={props.title}
      aria-busy={busy} onClick={event => event.stopPropagation()}>
      <strong>{props.title}</strong>
      {props.children}
      {props.helper ? <div className={styles.helper}>
        {error ? <Feedback>{error}</Feedback> : props.helper}
      </div> : <Feedback reserve>{error}</Feedback>}
      <div className={styles.actions}>
        <Button kind="quiet" disabled={busy} onClick={cancel}>{props.cancelLabel}</Button>
        <Button kind={props.danger === false ? "primary" : "danger"}
          disabled={busy || props.disabled} busyLabel={props.busyLabel} onClick={commit}>
          {props.confirmLabel}
        </Button>
      </div>
    </div>
  );
}
