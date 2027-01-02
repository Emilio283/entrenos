"use client";

import { useReview } from "./save-notice";
import { Feedback } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { ChevronRight, Images, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Confirmation } from "@/components/ui/confirmation";
import { signOutOthers } from "./account-sessions";
import Link from "next/link";
import { ReturnLink } from "../ui/return-link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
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
import { PreferenceRows } from "./preference-rows";
import { usePreferences } from "./use-preferences";
import type { Language, Theme } from "@/lib/domain/types";
import { ChangePhoto } from "./change-photo";
import s from "./account.module.css";

type Props = { originalName?: string; email: string; theme: Theme | null; language: Language | null };

export function useProfileFeedback(nameError: string | false) {
  const { t } = useText();
  const [undo, setUndo] = useState<"clear" | "newer" | "older">("clear");
  const [previous, remember] = useState(nameError);
  if (previous !== nameError) {
    remember(nameError);
    if (nameError && undo === "newer") setUndo("older");
  }
  const message = undo === "newer" || (undo === "older" && !nameError) ? t.ui.failed : nameError;
  return { message, onUndoFailure: (failed: boolean) => setUndo(failed ? "newer" : "clear") };
}

export function Account({ originalName, email, theme, language, page = false }: Props & { page?: boolean }) {
  const { t } = useText();
  const [notice, setNotice] = useState("");
  const [confirm, ask] = useState(false);
  const [closing, setClosing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { id, me } = useGroup();
  const profileName = originalName ?? me.name;
  const feedback = useId();
  const [status, setStatus] = useState("");
  const router = useRouter();
  const { busy, failed, fail, save, flushName, latestName } = usePreferences();
  const { open, show } = useProfileSettings();
  const desktop = useDesktop();
  const settingsPath = "/g/" + encodeURIComponent(id) + "/ajustes";
  const copy = t.person;

  function finish(event: React.KeyboardEvent<HTMLInputElement>) {
    finishField(event, () => { review.clear(); warn(""); });
  }

  const [account, switchAccount] = useState(false);
  useOverlayBack(close, page && account);
  const [data, load] = useState<Awaited<ReturnType<typeof settingsGroups>>>();
  const [invalid, warn] = useState("");
  const nameField = useRef<HTMLInputElement>(null);
  const editing = useRef<HTMLInputElement | null>(null);
  const review = useReview(page && !account ? me.id : undefined, id, undefined, value => {
    const input = nameField.current;
    if (!input) return;
    input.value = value;
    input.focus();
    editing.current = null;
  }, name => save({ name }));
  function saveName() {
    const raw = editing.current?.value;
    const value = raw?.trim();
    editing.current = null;
    if (value && value.length <= 40 && value !== (latestName() ?? profileName)) save({ name: raw });
  }
  const leaving = useEffectEvent((event?: Event) => {
    saveName();
    if (event || document.hidden) flushName();
  });
  // Next hides the page before other popstate listeners run, so Back is caught in the cleanup.
  useLayoutEffect(() => {
    if (!page) return;
    window.addEventListener("pagehide", leaving);
    return () => {
      window.removeEventListener("pagehide", leaving);
      leaving();
    };
  }, [page]);
  useLayoutEffect(() => () => { editing.current = null; }, [account, me.id, profileName]);

  const nameError = invalid || (failed === "uncertain" ? t.camera.uncertain
    : failed === true ? t.saveFailed
    : failed === "refused" || review.refused ? copy.unsavedName : false);
  const { message, onUndoFailure } = useProfileFeedback(nameError);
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
      setNotice(copy.signedOut);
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
      {status === "#taken" && <Feedback>{copy.taken}</Feedback>}
      <section>
        <h2>{copy.accountTitle}</h2>
        <div className={s.profileEdit}>
          <div className={s.portrait}><ChangePhoto onUndoFailure={onUndoFailure} /></div>
          <label className={s.field}>{copy.name}
            <input ref={nameField} className={field.field} aria-describedby={feedback} type="text" onKeyDown={finish} key={profileName} defaultValue={profileName} required aria-invalid={!!invalid}
              onFocus={e => { if (!review.active) editing.current = e.currentTarget; }} onBlur={saveName}
              onChange={e => {
                review.clear();
                editing.current = e.currentTarget;
                const value = e.target.value.trim();
                fail(false);
                warn(!value ? copy.missing : value.length > 40 ? copy.long : "");
              }} />
          </label>
        </div>
        <div className={s.nameHelp} id={feedback}>
          <span aria-hidden={!!message}>{copy.applies}</span>
          <Feedback>{message}</Feedback>
        </div>
        {review.button}
        <details onToggle={event => { if (!event.currentTarget.open) ask(false); }}>
          <summary data-press="">{email}<ChevronRight aria-hidden /></summary>
          <Button kind="quiet" disabled={closing} onClick={() => { editing.current = null; switchAccount(true); }}>{copy.switch}</Button>
          <Button kind="quiet" ref={trigger} hidden={confirm} aria-expanded={confirm} onClick={() => { setNotice(""); ask(true); }}>
            {copy.signOutOthers}
          </Button>
          {confirm && <Confirmation title={copy.signOutTitle}
            cancelLabel={t.camera.cancel} confirmLabel={copy.confirmSignOut}
            busyLabel={closing ? copy.signingOut : undefined}
            onConfirm={signOut} onCancel={() => ask(false)} returnFocus={trigger}
            helper={copy.staySignedIn} />}
          <p role="status">{notice}</p>
        </details>
        <PreferenceRows language={language} theme={theme} busy={busy} save={save} />
        {data?.past && <ReturnLink data-press="" className={s.row} href="/historial"><Images aria-hidden />{copy.past}<ChevronRight aria-hidden /></ReturnLink>}
        <form action="/api/auth/logout" method="post" onSubmit={() => { editing.current = null; }}>
          <Button kind="quiet" type="submit"><LogOut aria-hidden />{t.logout}</Button>
        </form>
      </section>
    </div>
  </main>;
}
