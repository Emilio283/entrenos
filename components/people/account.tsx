"use client";

import { ChevronRight, Ellipsis } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRefresh } from "@/components/ui/use-refresh";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Heading, LoginOptions, Options } from "./account-options";
import { settingsGroups } from "./settings-groups";
import { finishField } from "./profile-account";
import { peopleHref } from "../groups/panel";
import { useProfileSettings } from "./profile-groups";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Sheet } from "@/components/ui/sheet";
import { useOverlayBack } from "@/components/ui/track-back";
import { canGoBack } from "@/components/gallery/back";
import { isDesktop, useDesktop } from "@/components/group/phone-only";
import { usePreferences } from "./use-preferences";
import type { Language, Theme } from "@/lib/domain/types";
import { ChangePhoto } from "./change-photo";
import s from "./account.module.css";

type Props = { originalName?: string; email: string; theme: Theme | null; language: Language | null };

export function Account({ originalName, email, theme, language, page = false }: Props & { page?: boolean }) {
  const { t } = useText();
  const { id, me } = useGroup();
  const profileName = originalName ?? me.name;
  const [status, setStatus] = useState("");
  const refresh = useRefresh();
  const router = useRouter();
  const { busy, start, failed, fail, save } = usePreferences(undefined, language);
  const { open, show } = useProfileSettings();
  const desktop = useDesktop();
  const settingsPath = "/g/" + encodeURIComponent(id) + "/ajustes";
  const [menu, toggle] = useState(false);
  const copy = t.person;

  function finish(event: React.KeyboardEvent<HTMLInputElement>) {
    finishField(event, () => warn(""));
  }

  const [account, switchAccount] = useState(false);
  useOverlayBack(close, page && account);
  const [data, load] = useState<Awaited<ReturnType<typeof settingsGroups>>>();
  const [invalid, warn] = useState("");
  useEffect(() => {
    const hash = location.hash;
    if (!["#settings", "#verify", "#taken"].includes(hash)) return;
    if (hash === "#settings") {
      router.replace(peopleHref(id) + "#preferences");
      return;
    }
    if (!page && isDesktop()) {
      router.replace(settingsPath + hash);
      return;
    }
    const frame = requestAnimationFrame(() => {
      show(true);
      switchAccount(hash === "#verify");
      setStatus(hash);
      history.replaceState(history.state, "", location.pathname + location.search);
    });
    return () => cancelAnimationFrame(frame);
  }, [show, page, router, settingsPath, id]);
  useEffect(() => {
    if (!page && !open) return;
    let active = true;
    settingsGroups(me.id).then(value => { if (active) load(value); }).catch(() => { if (active) fail(true); });
    return () => { active = false; };
  }, [page, open, me.id, fail]);

  function remove() {
    toggle(false);
    fail(false);
    start(async () => {
      try {
        const result = await fetch("/api/people/photos?" + new URLSearchParams({ group: id, person: me.id }),
          { method: "DELETE" });
        if (!result.ok) throw new Error();
        await refresh();
      } catch { fail(true); }
    });
  }

  function close() {
    setStatus("");
    if (account) switchAccount(false);
    else if (page) {
      if (canGoBack(window)) router.back();
      else router.replace("/g/" + encodeURIComponent(id));
    }
    else { show(false); warn(""); }
  }

  const content = account ? <LoginOptions verify={status === "#verify"} email={email} back={close} /> : <div className={s.page}>
    <Heading title={copy.settings} back={close}>
      <IconButton label={copy.options} icon={Ellipsis} aria-expanded={menu}
        onClick={e => { e.currentTarget.focus(); toggle(true); }} />
    </Heading>
    {menu && <Options close={() => toggle(false)} remove={remove}
      account={() => { toggle(false); switchAccount(true); }} />}
    {status === "#taken" && <p role="alert">{copy.taken}</p>}
    <section>
      <div className={s.portrait}><ChangePhoto /></div>
      <label className={s.field}>{copy.name}
        <input onKeyDown={finish} key={profileName} defaultValue={profileName} required aria-invalid={!!invalid}
          onChange={e => {
            const value = e.target.value.trim();
            warn(!value ? copy.missing : value.length > 40 ? copy.long : "");
          }} onBlur={e => {
            const value = e.target.value.trim();
            if (!invalid && value !== profileName) save({ name: value }, { name: profileName });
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
      {data?.past && <Link className={s.row} href="/historial">{copy.past}<ChevronRight aria-hidden /></Link>}
    </section>
  </div>;
  if (page) return <main className={s.settings}>{content}</main>;
  return <>
    {desktop ? <Link href={settingsPath} aria-label={copy.settings}><Avatar person={me} size={88} /></Link> :
      <button aria-label={copy.settings} onClick={() => show(true)}><Avatar person={me} size={88} /></button>}
    <Sheet open={open} title={copy.settings} kind="full" onClose={close}>{content}</Sheet>
  </>;
}
