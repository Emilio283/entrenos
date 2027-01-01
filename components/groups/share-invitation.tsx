"use client";

import { Check, Link, Mail, Share, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { send } from "../share/send";
import { useText } from "../language";
import { IconButton } from "../ui/icon-button";
import { Sheet } from "../ui/sheet";
import { WhatsAppIcon } from "../ui/whatsapp-icon";
import { menuIndex } from "../ui/menu";
import s from "./groups.module.css";

export function emailDraft(email: string, subject: string, body: string) {
  return "mailto:" + encodeURIComponent(email).replace("%40", "@") +
    "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
}

export function sharePath(group: string, invitation?: string) {
  return "/?" + new URLSearchParams(invitation ? { invite: invitation } : { group });
}

export function ShareInvitation({ group, invitation, email, name, auto }: {
  group: string; invitation?: string; email: string; name: string; auto: boolean;
}) {
  const { t: { groups: t, ui } } = useText();
  const rail = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, expand] = useState(false);
  const [fallback, show] = useState("");
  const [copied, check] = useState(false);

  useEffect(() => {
    if (!auto) return;
    const frame = requestAnimationFrame(() => {
      rail.current?.scrollIntoView({ block: "nearest" });
      toggle.current?.focus({ preventScroll: true });
      expand(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [auto]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => check(false), 1300);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!rail.current?.contains(event.target as Node)) expand(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  async function pick(channel: "mail" | "copy" | "whatsapp") {
    expand(false);
    toggle.current?.focus({ preventScroll: true });
    const link = location.origin + sharePath(group, invitation);
    const message = t.message(name) + " " + link;
    if (channel === "whatsapp") return send(message);
    if (channel === "mail") {
      location.href = emailDraft(email, t.subject(name), message);
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      check(true);
    } catch {
      show(link);
    }
  }

  const label = open ? ui.close : t.shareInvite;
  return <>
    <div ref={rail} className={s.rail} role="group" aria-label={email} data-open={open}
      onKeyDown={event => {
        if (!open) return;
        if (event.key === "Escape") {
          event.preventDefault();
          expand(false);
          toggle.current?.focus();
          return;
        }
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
        const key = event.key === "ArrowLeft" ? "ArrowDown" : event.key === "ArrowRight" ? "ArrowUp" : event.key;
        const index = menuIndex(key, buttons.indexOf(event.target as HTMLButtonElement), buttons.length);
        if (index === undefined) return;
        event.preventDefault();
        buttons[index].focus();
      }}>
      <IconButton ref={toggle} label={label} title={label} icon={open ? X : copied ? Check : Share}
        aria-expanded={open} onClick={e => { e.currentTarget.focus(); expand(!open); }} />
      <IconButton disabled={!open} label={t.copy} title={t.copy} icon={Link} onClick={() => pick("copy")} />
      <IconButton disabled={!open} label={t.email} title={t.email} icon={Mail} onClick={() => pick("mail")} />
      <button type="button" disabled={!open} aria-label="WhatsApp" title="WhatsApp" onClick={() => pick("whatsapp")}>
        <WhatsAppIcon size={25} />
      </button>
    </div>
    {copied && <output className={s.feedback}>{t.copied}</output>}
    <Sheet open={!!fallback} kind="bottom" title={t.link} onClose={() => show("")}>
      <div className={s.stack}><h2>{t.link}</h2>
        <input aria-label={t.link} value={fallback} readOnly onFocus={e => e.currentTarget.select()} />
      </div>
    </Sheet>
  </>;
}
