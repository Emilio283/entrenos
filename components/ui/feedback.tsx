"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useText } from "../language";
import { Button } from "./button";
import s from "./controls.module.css";

export function Feedback({ children, reserve, id, className = "" }: {
  children: ReactNode; reserve?: boolean; id?: string; className?: string;
}) {
  if (!children && !reserve) return null;
  return <div className={s.feedback + " " + className} id={id} role="alert" data-reserve={reserve}>{children}</div>;
}

export function Empty({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={s.empty + " " + className}>{children}</div>;
}

export { Loading } from "./loading";

export function Gone({ back }: { back: () => void }) {
  const { t } = useText();
  return <div className={s.retry} data-draft="">
    <Empty>{t.workoutGone}</Empty>
    <Button kind="quiet" onClick={back}>{t.ui.backGroup}</Button>
  </div>;
}

function subscribe(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

export function useOffline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine === false, () => false);
}

export function Retry({ retry, children, quiet, message, label }: { label?: string; retry: () => void; children?: ReactNode; quiet?: boolean; message?: string }) {
  const { t } = useText();
  const offline = useOffline();
  return <div className={s.retry}>
    <Feedback>{message ?? (offline ? t.ui.offline : children ?? t.failed)}</Feedback>
    <Button kind={quiet ? "quiet" : "primary"} style={quiet ? { background: "transparent" } : undefined} onClick={retry}>{label ?? t.retry}</Button>
  </div>;
}
