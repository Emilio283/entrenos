"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Sheet } from "@/components/ui/sheet";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import type { Post } from "@/lib/domain/posts";
import { Bubble } from "./bubble";
import { persist, previews, type Draft, type Preview } from "./draft";
import { formatMessage } from "@/lib/domain/share";
import { canAttach, send } from "./send";
import { useKeyboard } from "./use-keyboard";
import { usePhoto } from "./use-photo";
import s from "./whatsapp.module.css";

export function WhatsApp({ post }: { post: Post }) {
  const { t } = useText();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const failure = failed && <div role="alert">{t.saveFailed}</div>;
  const close = () => setOpen(false);
  return <>
    <button className={s.trigger} type="button" aria-label={t.share.whatsapp} onClick={() => { setFailed(false); setOpen(true); }}>
      <WhatsAppIcon size={27} />
    </button>
    <Sheet title={t.share.preview} open={open} kind="bottom" onClose={close}>
      {open && <Load key={post.id} post={post.id} close={close} fail={() => setFailed(true)} />}
      {open && failure}
    </Sheet>
    {!open && failure}
  </>;
}

type Props = { post: string; close: () => void; fail: () => void };

function Load(props: Props) {
  const { id } = useGroup();
  const { t } = useText();
  const [groups, setGroups] = useState<Preview[]>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    previews(id, props.post, controller.signal).then(setGroups).catch(() => {
      if (!controller.signal.aborted) setGroups([]);
    });
    return () => controller.abort();
  }, [id, props.post, attempt]);
  if (!groups) return <div role="status">{t.share.loading}</div>;
  if (!groups.length) return <button type="button" className={s.restore} onClick={() => {
    setGroups(undefined);
    setAttempt(n => n + 1);
  }}>{t.retry}</button>;
  return <Composer {...props} groups={groups} />;
}

function Composer({ groups, post, close, fail }: Props & { groups: Preview[] }) {
  const { t } = useText();
  const [selected, select] = useState(0);
  const [drafts, setDrafts] = useState<Draft[]>(() => groups.map(group => ({
    ...group.style, pinned: Boolean(group.style.line), sentence: group.sentence,
  })));
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const group = groups[selected];
  const draft = drafts[selected];
  const photo = usePhoto(group.photo);
  const attach = group.photo && draft.photo;
  const link = new URL("/p/"+encodeURIComponent(post), window.location.origin).href;
  const text = formatMessage(group, link, draft);
  const file = attach ? photo?.file : undefined;
  const ref = useKeyboard();
  const delayed = useRef<(() => void) | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => delayed.current?.(), []);

  function update(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    setDrafts(drafts.map((value, index) => index === selected ? next : value));
    if ("photo" in changes || "list" in changes) {
      void persist(group.id, post, { photo: changes.photo, list: changes.list }, fail);
      return;
    }
    if (!("pinned" in changes) && !("line" in changes && next.pinned)) return;
    window.clearTimeout(timer.current);
    const save = () => {
      window.clearTimeout(timer.current);
      delayed.current = null;
      void persist(group.id, post, { line: next.pinned ? next.line : "" }, fail);
    };
    if ("pinned" in changes) save();
    else {
      delayed.current = save;
      timer.current = window.setTimeout(save, 400);
    }
  }

  async function confirm() {
    setSending(true);
    try {
      await send(text, file);
      close();
    } catch (reason) {
      if (!(reason instanceof Error && reason.name === "AbortError")) setError(t.share.sendError);
    } finally {
      setSending(false);
    }
  }

  return <div ref={ref} className={s.composer}>
    {groups.length > 1 && <div className={s.tabs}>
      {groups.map(({ id, name }, index) => <button key={id} type="button"
        aria-pressed={selected === index} onClick={event => {
          delayed.current?.();
          select(index);
          const button = event.currentTarget;
          requestAnimationFrame(() => button.scrollIntoView({ block: "nearest", inline: "nearest" }));
        }}>
          {name}{selected === index && <Check size={22} strokeWidth={1.75} aria-hidden />}
        </button>)}
    </div>}
    <div key={group.id} className={s.scroll}>
      <Bubble group={group} draft={draft} link={link} image={photo?.url} update={update} />
    </div>
    {(error || (attach && photo && !photo.file)) &&
      <div role="alert">{error || t.share.sendError}</div>}
    {file && !canAttach(text, file) && <small role="status">{t.share.textOnly}</small>}
    <button type="button" className={s.send} aria-label={t.share.whatsapp}
      disabled={sending || Boolean(attach && !photo?.file)} onClick={confirm}>
      <WhatsAppIcon size={34} />
    </button>
  </div>;
}
