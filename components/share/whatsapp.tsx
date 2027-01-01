"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Sheet } from "@/components/ui/sheet";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import type { Post } from "@/lib/domain/posts";
import { Bubble } from "./bubble";
import { messageDraft, persist, previews, type Draft, type Preview } from "./draft";
import { formatMessage } from "@/lib/domain/share";
import { send } from "./send";
import { useKeyboard } from "./use-keyboard";
import { usePhoto } from "./use-photo";
import s from "./whatsapp.module.css";

export function WhatsApp({ post }: { post: Post }) {
  const { t } = useText();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <button className={s.trigger} type="button" aria-label={t.share.whatsapp} onClick={() => setOpen(true)}>
      <WhatsAppIcon size={27} />
    </button>
    <Sheet title={t.share.preview} open={open} kind="bottom" onClose={close}>
      {open && <Load key={post.id} post={post} close={close} />}
    </Sheet>
  </>;
}

type Props = { post: Post; close: () => void };

function Load(props: Props) {
  const { id } = useGroup();
  const { t } = useText();
  const [groups, setGroups] = useState<Preview[]>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    previews(id, props.post.id, controller.signal).then(setGroups).catch(() => {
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

function Composer({ groups, post, close }: Props & { groups: Preview[] }) {
  const { t } = useText();
  const [selected, select] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const group = groups[selected] ?? groups[0];
  const draft = messageDraft(group, drafts[group.id]);
  const photo = usePhoto(group.photo);
  const attach = group.photo && draft.photo;
  const link = new URL("/p/"+encodeURIComponent(post.id), window.location.origin).href;
  const ref = useKeyboard();
  function update(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    if ("line" in changes) { next.pinned = false; next.manual = true; }
    if ("pinned" in changes) { next.saved = next.pinned ? next.line : ""; next.manual = true; }
    setDrafts({ ...drafts, [group.id]: next });
    if ("sentence" in changes || "line" in changes) return;
    const style = "pinned" in changes ? { line: next.saved } : { photo: changes.photo, list: changes.list };
    void persist(group.id, post.id, style, t.saveFailed);
  }

  async function confirm() {
    setSending(true);
    try {
      await send(formatMessage(group, link, draft), attach ? photo?.file : undefined);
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
    <button type="button" className={s.send} aria-label={t.share.whatsapp}
      disabled={sending || Boolean(attach && !photo?.file)} onClick={confirm}>
      <WhatsAppIcon size={34} />
    </button>
  </div>;
}
