"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { useOverlayBack } from "@/components/ui/track-back";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import type { Post } from "@/lib/domain/posts";
import { formatMessage, type receipt } from "@/lib/domain/share";
import { Bubble } from "./bubble";
import { persist, previews, type Draft, type Preview } from "./draft";
import { GroupChooser } from "@/components/ui/group-chooser";
import { resetSwipe, useSwipe } from "./motion";
import { canAttach, send } from "./send";
import { savedChanges, useSteps } from "./steps";
import { useKeyboard } from "@/components/ui/use-keyboard";
import { usePhoto } from "./use-photo";
import s from "./whatsapp.module.css";

function MessageBack({ back }: { back: () => void }) {
  useOverlayBack(back);
  useLayoutEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      back();
    }
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [back]);
  return null;
}

type Tap = Pick<MouseEvent, "detail" | "clientX" | "clientY" | "timeStamp">;

export function repeatTap(first: Tap, next: Tap) {
  return first.detail > 0 && next.detail > 0 && next.timeStamp - first.timeStamp < 400 &&
    Math.hypot(next.clientX - first.clientX, next.clientY - first.clientY) < 12;
}

type Source = ReturnType<typeof receipt>;

export function WhatsApp({ post, source, children }: { post: Post; source: Source; children: ReactNode | ((open: boolean) => ReactNode) }) {
  const { id } = useGroup();
  const { t } = useText();
  const steps = useSteps();
  const { open } = steps;
  const [expanded, expand] = useState(false);
  const back = expanded ? () => expand(false) : steps.back;
  const shell = useRef<HTMLDivElement>(null);
  useKeyboard(shell, open);
  const track = useRef<HTMLDivElement>(null);
  const swipe = useSwipe(back, expanded);
  const trigger = useRef<Tap | null>(null);
  const action = useRef<HTMLButtonElement>(null);
  const arrow = useRef<HTMLButtonElement>(null);
  const [attempt, retry] = useState(0);
  const [loaded, setLoaded] = useState<{ source: Source; groups: Preview[] }>();
  const [selected, select] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const groups = loaded?.source === source ? loaded?.groups : undefined;
  const group = groups?.find(g => g.id === selected) ?? groups?.[0];
  const draft = group && steps.draft(group);
  const photo = usePhoto(group?.photo);
  const attach = group?.photo && draft?.photo;
  const file = attach ? photo?.file : undefined;
  const link = group ? new URL("/p/"+encodeURIComponent(post.id), window.location.origin).href : "";
  const text = group && draft ? formatMessage(group, link, draft) : "";

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    previews(source?.id ?? id, post.id, signal).catch(() => []).then(groups => {
      if (!signal.aborted) setLoaded({ source, groups });
    });
    return () => controller.abort();
  }, [id, source, post.id, attempt]);

  const previous = useRef(open);
  useLayoutEffect(() => {
    if (previous.current === open) return;
    previous.current = open;
    if (!open) {
      resetSwipe(track.current!);
    } else {
      shell.current!.querySelector("."+s.scroll)?.scrollTo(0, 0);
    }
    (open ? arrow : action).current?.focus({ preventScroll: true });
  }, [open, shell]);

  const [direction, setDirection] = useState(1);
  function choose(id: string) {
    if (groups && group) setDirection(groups.findIndex(item => item.id === id) > groups.indexOf(group) ? 1 : -1);
    select(id);
  }

  function update(changes: Partial<Draft>) {
    if (!group || !draft) return;
    if (!("pinned" in changes)) steps.edit(group, changes);
    const saved = savedChanges(changes, draft.line);
    setError("");
    if (saved) void persist(group.id, post.id, saved, () => setError(t.saveFailed),
      line => steps.edit(group, { saved: line, manual: true }));
  }

  async function confirm({ detail, clientX, clientY, timeStamp }: MouseEvent) {
    const tap = { detail, clientX, clientY, timeStamp };
    if (!open) {
      trigger.current = tap;
      setError("");
      select("");
      steps.enter();
      return;
    }
    if (trigger.current && repeatTap(trigger.current, tap)) return;
    if (!group || sending || (attach && !file)) return;
    setSending(true);
    try {
      await send(text, file);
      back();
    } catch (reason) {
      if (!(reason instanceof Error && reason.name === "AbortError")) setError(t.share.sendError);
    } finally {
      setSending(false);
    }
  }

  const control = <button ref={action} data-press="" type="button" className={s.action} hidden={expanded} data-send={open}
    aria-busy={sending} aria-label={open ? t.share.send : t.share.whatsapp}
    disabled={open && (sending || !group || Boolean(attach && !file))} onClick={confirm}>
    <WhatsAppIcon size={26} />
  </button>;

  return <div ref={shell} className={s.shell}>
    <div ref={track} className={s.track} data-open={open} {...(open ? swipe : {})}>
      <div className={s.done} inert={open}>
        {typeof children === "function" ? children(open) : children}
        {!open && control}
      </div>
      <section className={s.composer} inert={!open} data-choosing={expanded} aria-label={t.share.preview}>
        {open && <MessageBack back={back} />}
        <GroupChooser groups={groups ?? []} selected={group?.id ?? ""} choose={choose}
          expanded={expanded} onExpand={expand}
          before={<IconButton ref={arrow} icon={ArrowLeft} label={t.back} onClick={back} />} />
        <div key={group?.id} className={s.scroll} data-reverse={direction < 0} hidden={expanded}>
          {!groups ? <div role="status">{t.share.loading}</div> : group && draft ?
            <Bubble group={group} draft={draft} link={link} image={photo?.url} update={update} /> :
            <button type="button" data-press="" className={s.restore} onClick={() => {
              setLoaded(undefined);
              retry(n => n + 1);
            }}>{t.retry}</button>}
        </div>
        {!expanded && attach && photo?.retry && <div role="alert">{t.share.sendError}
          <button data-press="" type="button" className={s.restore} onClick={photo.retry}>{t.retry}</button>
        </div>}
        {!expanded && file && !canAttach(text, file) && <small role="status">{t.share.textOnly}</small>}
        {open && control}
      </section>
    </div>
    {!expanded && error && <div className={s.error} role="alert">{error}</div>}
  </div>;
}
