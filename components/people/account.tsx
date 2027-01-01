"use client";

import { Bell, BellOff, ChevronRight, Ellipsis } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { Heading, LoginOptions, Options } from "./account-options";
import { settingsGroups } from "./settings-groups";
import { Faces } from "@/components/ui/faces";
import { Overlay } from "@/components/ui/overlay";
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
  const { t, locale } = useText();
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

  const [account, switchAccount] = useState(false);
  const [list, showList] = useState(false);
  const [data, load] = useState<Awaited<ReturnType<typeof settingsGroups>>>();
  const [invalid, warn] = useState("");
  const Alert = muted ? BellOff : Bell;
  useEffect(() => {
    if (location.hash === "#settings") {
      const frame = requestAnimationFrame(() => show(true));
      return () => cancelAnimationFrame(frame);
    }
  }, []);
  useEffect(() => {
    if (!open) return;
    let active = true;
    settingsGroups(me.id).then(value => { if (active) load(value); }).catch(() => { if (active) fail(true); });
    return () => { active = false; };
  }, [open, me.id]);

  function remove() {
    toggle(false);
    fail(false);
    start(async () => {
      try {
        const result = await fetch("/api/people/photos?" + new URLSearchParams({ group: id, person: me.id }),
          { method: "DELETE" });
        if (!result.ok) throw new Error();
        router.refresh();
      } catch { fail(true); }
    });
  }

  function close() {
    if (account) switchAccount(false);
    else { show(false); warn(""); }
  }

  return <>
    <button aria-label={copy.settings} onClick={() => show(true)}><Avatar person={me} size={88} /></button>
    <Sheet open={open} title={copy.settings} kind="full" onClose={close}>
      {account ? <LoginOptions email={email} back={close} /> : <div className={s.page}>
        <Heading title={copy.settings} back={close}>
          <IconButton label={copy.options} icon={Ellipsis} aria-expanded={menu}
            onClick={e => { e.currentTarget.focus(); toggle(true); }} />
        </Heading>
        {menu && <Options close={() => toggle(false)} remove={remove}
          account={() => { toggle(false); switchAccount(true); }} />}
        <div className={s.split}>
          <section>
            <div className={s.portrait}><ChangePhoto /></div>
            <label className={s.field}>{copy.name}
              <input key={me.name} defaultValue={me.name} required aria-invalid={!!invalid}
                onChange={e => {
                  const value = e.target.value.trim();
                  warn(!value ? copy.missing : value.length > 40 ? copy.long : "");
                }} onBlur={e => {
                  const value = e.target.value.trim();
                  if (!invalid && value !== me.name) save({ name: value }, { name: me.name });
                }} />
            </label>
            {(invalid || failed) && <p role="alert">{invalid || t.saveFailed}</p>}
            <p>{copy.applies}</p>
            <button className={s.row} onClick={() => switchAccount(true)}><span>{email}</span><ChevronRight aria-hidden /></button>
            <label className={s.row}>{t.gallery.language}
              <select disabled={busy} value={language ?? ""} onChange={e =>
                save({ language: e.target.value as Language || null }, { language })}>
                <option value="">{copy.device}</option>
                <option lang="es" value="es">{t.gallery.spanish}</option>
                <option lang="en" value="en">{t.gallery.english}</option>
              </select>
            </label>
            <label className={s.row}>{t.gallery.theme}
              <select disabled={busy} value={theme ?? ""} onChange={e =>
                save({ theme: e.target.value as Theme || null }, { theme })}>
                <option value="">{copy.device}</option>
                <option value="light">{t.gallery.light}</option>
                <option value="dark">{t.gallery.dark}</option>
              </select>
            </label>
          </section>
          <section>
            <h2>{name}</h2>
            {data?.groups.find(g => g.id === id)?.admin && <p>{t.groups.admin}</p>}
            <button className={s.row} disabled={busy} aria-pressed={!muted} onClick={() => save({ muted: !muted }, { muted })}>
              {muted ? copy.muted : copy.alerts}<Alert aria-hidden />
            </button>
            <label className={s.field}>{copy.line}
              <input key={line} defaultValue={line} placeholder={copy.blank} maxLength={280} onBlur={e => {
                if (line !== e.target.value) save({ line: e.target.value }, { line });
              }} />
            </label>
            {data && data.groups.length > 1 && <button className={s.row}
              onClick={e => { e.currentTarget.focus(); showList(true); }}>{copy.groups}<ChevronRight aria-hidden /></button>}
            {data?.past && <Link className={s.row} href="/historial">{copy.past}<ChevronRight aria-hidden /></Link>}
            {list && <Overlay kind="menu" title={copy.groups} onClose={() => showList(false)}>
              <div className={s.menu}>
                <div className={s.identity}>{copy.groups}</div>
                {data?.groups.map(g => <Link key={g.id} aria-current={g.id === id ? "page" : undefined}
                  href={"/g/" + g.id + "/personas/" + me.id + "#settings"} onClick={() => showList(false)}>
                  <strong>{g.name}</strong><Faces people={g.faces} /><b>{g.count.toLocaleString(locale)}</b>
                </Link>)}
              </div>
            </Overlay>}
          </section>
        </div>
      </div>}
    </Sheet>
  </>;
}
