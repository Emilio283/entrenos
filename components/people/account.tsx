"use client";

import { ChevronRight, Images, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Confirmation } from "@/components/ui/confirmation";
import { useUndo } from "@/components/ui/undo";
import { signOutOthers } from "./account-sessions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Heading, LoginOptions } from "./account-options";
import { settingsGroups } from "./settings-groups";
import { finishField } from "./profile-account";
import { peopleHref } from "../groups/panel";
import { useProfileSettings } from "./profile-groups";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { useOverlayBack } from "@/components/ui/track-back";
import { canGoBack } from "@/components/gallery/back";
import { useDesktop } from "@/components/group/phone-only";
import { usePreferences } from "./use-preferences";
import type { Language, Theme } from "@/lib/domain/types";
import { ChangePhoto } from "./change-photo";
import s from "./account.module.css";

type Props = { originalName?: string; email: string; theme: Theme | null; language: Language | null };

export function Account({ originalName, email, theme, language, page = false }: Props & { page?: boolean }) {
  const { t, locale } = useText();
  const es = locale.startsWith("es");
  const notice = useUndo();
  const [confirm, ask] = useState(false);
  const [closing, setClosing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { id, me } = useGroup();
  const profileName = originalName ?? me.name;
  const [status, setStatus] = useState("");
  const router = useRouter();
  const { busy, failed, fail, save } = usePreferences(undefined, language);
  const { open, show } = useProfileSettings();
  const desktop = useDesktop();
  const settingsPath = "/g/" + encodeURIComponent(id) + "/ajustes";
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
    if (!page) {
      router.replace(settingsPath + hash);
      return;
    }
    const frame = requestAnimationFrame(() => {
      switchAccount(hash === "#verify");
      setStatus(hash);
      history.replaceState(history.state, "", location.pathname + location.search);
    });
    return () => cancelAnimationFrame(frame);
  }, [page, router, settingsPath, id]);
  useEffect(() => {
    if (!page) {
      if (open) {
        show(false);
        router.push(settingsPath);
      }
      return;
    }
    let active = true;
    settingsGroups(me.id).then(value => { if (active) load(value); }).catch(() => { if (active) fail(true); });
    return () => { active = false; };
  }, [page, open, me.id, fail, show, router, settingsPath]);

  async function signOut() {
    setClosing(true);
    try {
      if (!await signOutOthers(me.id)) throw new Error();
      ask(false);
      notice(es ? "Otras sesiones cerradas" : "Other devices signed out");
    } finally {
      setClosing(false);
    }
  }

  function close() {
    setStatus("");
    if (account) switchAccount(false);
    else if (canGoBack(window)) router.back();
    else router.replace("/g/" + encodeURIComponent(id));
  }

  if (!page) return desktop ? <Link href={settingsPath} aria-label={copy.settings}><Avatar person={me} size={88} /></Link> :
    <button data-press="" aria-label={copy.settings} onClick={() => show(true)}><Avatar person={me} size={88} /></button>;

  if (account) return <main className={s.settings}>
    <LoginOptions verify={status === "#verify"} email={email} back={close} />
  </main>;

  return <main className={s.settings}>
    <div className={s.page}>
      <Heading title={copy.settings} back={close} />
      {status === "#taken" && <p role="alert">{copy.taken}</p>}
      <section>
        <h2>{es ? "Mi cuenta" : "My account"}</h2>
        <div className={s.profileEdit}>
          <div className={s.portrait}><ChangePhoto /></div>
          <label className={s.field}>{copy.name}
            <input type="text" onKeyDown={finish} key={profileName} defaultValue={profileName} required aria-invalid={!!invalid}
              onChange={e => {
                const value = e.target.value.trim();
                warn(!value ? copy.missing : value.length > 40 ? copy.long : "");
              }} onBlur={e => {
                const value = e.target.value.trim();
                if (!invalid && value !== profileName) save({ name: value }, { name: profileName });
              }} />
          </label>
        </div>
        {(invalid || failed) && <p role="alert">{invalid || t.saveFailed}</p>}
        <p>{copy.applies}</p>
        <details onToggle={event => { if (!event.currentTarget.open) ask(false); }}>
          <summary data-press="">{email}<ChevronRight aria-hidden /></summary>
          <Button kind="quiet" disabled={closing} onClick={() => switchAccount(true)}>{copy.switch}</Button>
          <Button kind="quiet" ref={trigger} hidden={confirm} aria-expanded={confirm} onClick={() => ask(true)}>
            {es ? "Cerrar otras sesiones" : "Sign out other devices"}
          </Button>
          {confirm && <Confirmation title={es ? "¿Cerrar las otras sesiones?" : "Sign out other devices?"}
            cancelLabel={t.camera.cancel} confirmLabel={es ? "Cerrar sesiones" : t.logout}
            busyLabel={closing ? es ? "Cerrando…" : "Signing out…" : undefined}
            onConfirm={signOut} onCancel={() => ask(false)} returnFocus={trigger}>
            <p>{es ? "Vas a seguir conectado en este dispositivo." : "You’ll stay signed in here."}</p>
          </Confirmation>}
        </details>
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
        {data?.past && <Link data-press="" className={s.row} href="/historial"><Images aria-hidden />{copy.past}<ChevronRight aria-hidden /></Link>}
        <form action="/api/auth/logout" method="post">
          <Button kind="quiet" type="submit"><LogOut aria-hidden />{t.logout}</Button>
        </form>
      </section>
    </div>
  </main>;
}
