"use client";

import { Check, Link, Mail, Share, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { send } from "../share/send";
import { useText } from "../language";
import { IconButton } from "../ui/icon-button";
import { useDisclosure } from "../ui/disclosure";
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

export function autoOpen(auto: boolean, shown: { current: boolean }, open: () => void) {
  if (!auto) shown.current = false;
  if (!auto || shown.current) return;
  const frame = requestAnimationFrame(() => {
    shown.current = true;
    open();
  });
  return () => cancelAnimationFrame(frame);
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

  const shown = useRef(false);
  useEffect(() => autoOpen(auto, shown, () => {
    rail.current?.scrollIntoView({ block: "nearest" });
    toggle.current?.focus({ preventScroll: true });
    expand(true);
  }), [auto]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => check(false), 1300);
    return () => clearTimeout(timer);
  }, [copied]);

  useDisclosure(open, rail, toggle, () => expand(false));

  async function pick(channel: "mail" | "copy" | "whatsapp") {
    const link = location.origin + sharePath(group, invitation);
    const message = t.message(name) + " " + link;
    if (channel === "mail") {
      location.href = emailDraft(email, t.subject(name), message);
      return;
    }
    expand(false);
    toggle.current?.focus({ preventScroll: true });
    if (channel === "whatsapp") return send(message);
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
      onBlur={event => {
        const next = event.relatedTarget;
        if (!next || event.currentTarget.contains(next)) return;
        // Only the keyboard closes it here: a press closes it on its click. The next element shows its focus a frame later.
        requestAnimationFrame(() => { if (next.matches(":focus-visible")) expand(false); });
      }}
      onKeyDown={event => {
        if (!open) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
        const key = event.key === "ArrowLeft" ? "ArrowUp" : event.key === "ArrowRight" ? "ArrowDown" : event.key;
        const index = menuIndex(key, buttons.indexOf(event.target as HTMLButtonElement), buttons.length);
        if (index === undefined) return;
        event.preventDefault();
        buttons[index].focus();
      }}>
      <div inert={!open}>
        <button data-press="" type="button" disabled={!open} aria-label="WhatsApp" title="WhatsApp" onClick={() => pick("whatsapp")}>
          <WhatsAppIcon size={22} />
        </button>
        <IconButton disabled={!open} label={t.email} title={t.email} icon={Mail} onClick={() => pick("mail")} />
        <IconButton disabled={!open} label={t.copy} title={t.copy} icon={Link} onClick={() => pick("copy")} />
      </div>
      <IconButton ref={toggle} label={label} title={label} icon={open ? X : copied ? Check : Share}
        aria-expanded={open} onClick={e => { e.currentTarget.focus(); show(""); expand(!open); }} />
    </div>
    {copied && <output className={s.feedback}>{t.copied}</output>}
    {fallback && <input className={s.linkField} autoFocus aria-label={t.link} value={fallback} readOnly
      onFocus={event => event.currentTarget.select()} onBlur={() => show("")}
      onKeyDown={event => { if (event.key === "Escape") toggle.current?.focus(); }} />}
  </>;
}
