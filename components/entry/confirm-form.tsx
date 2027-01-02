"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useText } from "../language";
import { Button } from "../ui/button";
import { Feedback, useOffline } from "../ui/feedback";
import personal from "../people/account.module.css";

type Props = {
  className?: string;
  children: ReactNode;
  submit: string;
  disabled?: boolean;
  legacy?: boolean;
  reject?: string;
};

export function ConfirmForm({ className, children, submit, disabled, legacy, reject }: Props) {
  const { t } = useText();
  const offline = useOffline();
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<"save" | "reject">();
  const [failure, fail] = useState<"save" | "reject" | "invalid" | "refused">();
  useEffect(() => {
    function again(event: PageTransitionEvent) {
      if (!event.persisted) return;
      request.current?.abort();
      request.current = null;
      setBusy(undefined);
    }
    window.addEventListener("pageshow", again);
    return () => {
      window.removeEventListener("pageshow", again);
      request.current?.abort();
    };
  }, []);

  return <form className={className} action="/api/me/confirm" method="post" encType="multipart/form-data"
    onSubmit={async event => {
      event.preventDefault();
      if (request.current) return;
      const form = event.currentTarget;
      const { submitter } = event.nativeEvent;
      const body = new FormData(form, submitter);
      const controller = new AbortController();
      request.current = controller;
      const action = body.has("reject") ? "reject" : "save";
      setBusy(action);
      fail(undefined);
      try {
        const response = await fetch("/api/me/confirm", {
          method: "POST", body, signal: controller.signal, credentials: "same-origin", mode: "same-origin", redirect: "follow",
        });
        if (controller.signal.aborted) return;
        if (response.status === 400) fail("invalid");
        else if (response.status === 403) fail("refused");
        else {
          if (!response.ok || !response.redirected || new URL(response.url).origin !== location.origin) throw new Error();
          location.replace(response.url);
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
        fail(action);
      }
      request.current = null;
      setBusy(undefined);
    }}>
    {children}
    {failure && <div style={legacy ? undefined : { margin: "20px 0 12px" }}>
      <Feedback>{failure === "invalid" ? t.groups.invalidPhoto : failure === "refused" ? t.saveRefused :
        offline ? t.ui.offline : t.saveFailed}</Feedback>
    </div>}
    <Button className={legacy ? personal.primary : undefined} type="submit" disabled={disabled || !!busy}
      busyLabel={busy === "save" ? t.camera.saving : undefined}>{failure === "save" ? t.retry : submit}</Button>
    {reject && <Button className={personal.row} kind="row" type="submit" name="reject" formNoValidate disabled={!!busy}
      busyLabel={busy === "reject" ? t.camera.saving : undefined}>{reject}</Button>}
  </form>;
}
