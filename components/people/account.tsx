"use client";

import { Ellipsis } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { SignOut } from "@/components/entry/sign-out";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Sheet } from "@/components/ui/sheet";
import { useUndo } from "@/components/ui/undo";
import { setPreferences } from "@/lib/client/preferences";
import type { Language, Theme } from "@/lib/domain/types";
import { ChangePhoto } from "./change-photo";
import s from "./account.module.css";

type Props = { email: string; theme: Theme | null; language: Language | null; line: string; muted: boolean };
type Changes = Parameters<typeof setPreferences>[0];

export function Account({ email, theme, language, line, muted }: Props) {
  const { t } = useText();
  const { id, me, name } = useGroup();
  const router = useRouter();
  const undo = useUndo();
  const [open, show] = useState(false);
  const [menu, toggle] = useState(false);
  const [busy, start] = useTransition();
  const [failed, fail] = useState(false);
  const copy = t.person;

  function save(changes: Changes, previous?: Changes) {
    fail(false);
    start(async () => {
      try {
        await setPreferences({ group: id, ...changes });
        if (previous) undo(copy.saved, () => save(previous));
        router.refresh();
      } catch {
        fail(true);
      }
    });
  }

  return <>
    <button aria-label={copy.settings} onClick={() => show(true)}><Avatar person={me} size={80} /></button>
    <Sheet open={open} title={copy.settings} kind="full" onClose={() => show(false)}>
      <section className={s.account}>
        <header>
          <h2>{copy.settings}</h2>
          <IconButton label={t.groups.options(me.name)} icon={Ellipsis} aria-expanded={menu} onClick={() => toggle(!menu)} />
        </header>
        {menu && <footer>
          <Link href={"/g/" + id + "/admin?view=people&leave=1"}>{t.groups.leave}</Link>
          <SignOut />
        </footer>}
        <ChangePhoto />
        <label>{copy.name}
          <input key={me.name} defaultValue={me.name} required maxLength={40} onBlur={e => {
            const value = e.target.value.trim();
            if (value !== me.name) save({ name: value }, { name: me.name });
          }} />
        </label>
        <label>{t.gallery.language}
          <select disabled={busy} value={language ?? ""} onChange={e =>
            save({ language: e.target.value as Language || null }, { language })}>
            <option value="">{t.gallery.system}</option>
            <option lang="es" value="es">{t.gallery.spanish}</option>
            <option lang="en" value="en">{t.gallery.english}</option>
          </select>
        </label>
        <label>{t.gallery.theme}
          <select disabled={busy} value={theme ?? ""} onChange={e =>
            save({ theme: e.target.value as Theme || null }, { theme })}>
            <option value="">{t.gallery.system}</option>
            <option value="light">{t.gallery.light}</option>
            <option value="dark">{t.gallery.dark}</option>
          </select>
        </label>
        <h2>{name}</h2>
        <label>{copy.alerts}
          <input disabled={busy} type="checkbox" checked={!muted} onChange={() => save({ muted: !muted }, { muted })} />
        </label>
        <label>{copy.line}
          <input key={line} defaultValue={line} maxLength={280} onBlur={e => {
            if (line !== e.target.value) save({ line: e.target.value }, { line });
          }} />
        </label>
        {failed && <p role="alert">{t.saveFailed}</p>}
        <Link href="/?groups=1">{t.groups.title}</Link>
        <Link href="/historial">{copy.past}</Link>
        <h2>{t.gallery.account}</h2>
        <span>{email}</span>
        <form method="post" action="/api/auth/google">
          <small>{copy.verify}</small><button>{copy.change}</button>
        </form>
      </section>
    </Sheet>
  </>;
}
