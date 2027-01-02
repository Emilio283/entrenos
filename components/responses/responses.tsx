"use client";

import { ActivityRetry } from "../post/activity-retry";
import { Feedback, Retry, useOffline } from "@/components/ui/feedback";
import { List } from "@/components/ui/list";
import { ColumnList, type Layer } from "./column-list";
import { Heart, Image as PhotoIcon, MessageCircle } from "lucide-react";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useAllConsumed } from "@/components/news/consumed";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { useDisclosure } from "@/components/ui/disclosure";
import type { Post } from "@/lib/domain/posts";
import { kinds, type Kind } from "@/lib/domain/responses";
import { Comments, Denied, keepField } from "./comments";
import { choose, optimistic, useChoice } from "./reactions";
import { useThread, type Threads } from "./use-thread";
import styles from "./responses.module.css";

const emoji = { heart: "❤️", fire: "🔥", strong: "💪", clap: "👏", laugh: "😂" };
type Props = { post: Post; full?: boolean; column?: HTMLDivElement | null; threads?: Threads; target?: string; onComments?: () => void;
  layer?: Layer };

export function Responses(props: Props) {
  const { id, me } = useGroup();
  const { post } = props;
  return <Controls key={JSON.stringify([id, me.id, post.id, post.photos.map(p => p.opened)])} {...props} />;
}

export function ReadFailure({ retry }: { retry: () => void }) {
  const { t: { responses: copy } } = useText();
  const offline = useOffline();
  return <div data-read-error="" onMouseDown={keepField}>
    <Feedback>{offline ? copy.offlineLabel : copy.loadFailed}</Feedback>
    <Button kind="quiet" onClick={retry}>{copy.retry}</Button>
  </div>;
}

function Controls({ post, full, column, threads, target, onComments, layer }: Props) {
  const { me, members } = useGroup();
  const { t, locale } = useText();
  const copy = t.responses;
  const [panel, setPanel] = useState<"comments" | "closing" | "voters" | undefined>(target !== undefined ? "comments" : undefined);
  const [question, ask] = useState<string>();
  const [pulse, setPulse] = useState<{ kind: Kind; drop: boolean }>();
  const root = useRef<HTMLDivElement>(null);
  const talk = useRef<HTMLButtonElement>(null);
  const totalButton = useRef<HTMLButtonElement>(null);
  const names = useId();
  const open = panel === "comments";
  const show = useCallback((next: boolean) => setPanel(next ? "comments" : undefined), []);
  const thread = useThread(post, !!full || open, threads);
  const { data, write, failed, key, denied, forget } = thread;
  const [held, hold] = useState(false);
  const expire = useEffectEvent(forget);
  useEffect(() => {
    if (!denied || full || open || held) return;
    const timer = setTimeout(expire, 8000);
    return () => clearTimeout(timer);
  }, [denied, full, open, held]);
  const loading = !data && !failed;
  const readError = full && failed === "read";
  const locked = !useAllConsumed(me.id, post.photos.filter(p => p.once && p.by !== me.id && !p.opened).map(p => p.id));
  const unlocked = !!data?.comments || (loading && !locked);
  const showing = open && unlocked;
  const canComment = showing || !!full && unlocked;
  const sendError = data && canComment && (failed === "comment" || failed === "offline")
    ? failed === "offline" ? copy.offline : t.saveFailed
    : undefined;
  const confirming = showing && question !== undefined && data?.comments?.some(note => note.id === question && note.by === me.id);
  if (question !== undefined && !confirming) ask(undefined);
  const choice = useChoice(key);
  const reactions = optimistic(data?.reactions ?? [], me.id, unlocked ? choice : undefined);
  const mine = reactions.find(r => r.by === me.id)?.kind;
  const primary = !full && unlocked ? mine ?? "heart" : undefined;
  const counts = new Map<Kind, number>();
  for (const { kind } of reactions) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const others = [...counts].filter(([kind]) => kind !== primary)
    .sort((a, b) => Number(b[0] === mine) - Number(a[0] === mine) || b[1] - a[1]).slice(0, primary ? 2 : 3);
  const covered = !!layer?.kind;
  const reacted = layer?.kind === "reactions" && !!reactions.length;
  const voters = full ? reacted && !layer.closing : panel === "voters" && !!reactions.length;
  if (panel === "voters" && !reactions.length) setPanel(undefined);
  const number = new Intl.NumberFormat(locale);
  const count = number.format(data?.count ?? 0);
  const total = number.format(reactions.length);
  const viewingComments = full && showing && !covered;
  const commentLabel = data ? copy.commentCount(count) : copy.comments;
  const bubble = <><MessageCircle aria-hidden />{data && <b>{count}</b>}</>;
  const emptied = useEffectEvent(() => layer?.close());
  useEffect(() => {
    if (layer?.kind === "reactions" && !reactions.length) emptied();
  }, [layer?.kind, reactions.length]);
  useDisclosure((voters || showing) && !confirming && !covered, root, voters ? totalButton : talk, () => setPanel(undefined), false);

  const who = <List names={reactions.map(r => members.find(m => m.id === r.by)?.name ?? "")} expanded page={full}>{reactions.map(({ by, kind }) => {
    const person = members.find(m => m.id === by);
    return person && <div className={styles.person} key={by}>
      <Avatar person={person} size={32} />{person.name}
      <span role="img" aria-label={copy.names[kind]}>{emoji[kind]}</span>
    </div>;
  })}</List>;

  function toggleComments() {
    if (!unlocked) return onComments?.();
    if (covered) {
      layer?.close(showing);
      return show(true);
    }
    if (showing && column) setPanel("closing");
    else show(!showing);
  }

  function react(kind: Kind) {
    const drop = mine === kind;
    setPulse({ kind, drop });
    void choose(key, drop ? null : kind, next => write("PUT", { kind: next }));
  }
  const effect = pulse && (pulse.drop ? styles.drop : styles.pop);
  return <div ref={root} className={styles.root} data-full={full} aria-busy={loading} onClick={e => e.stopPropagation()}
    onPointerEnter={event => hold(event.pointerType === "mouse")} onPointerLeave={() => hold(false)}
    onFocus={event => hold(event.target.matches(":focus-visible"))} onBlur={() => hold(false)}>
    {denied && !full && !(denied.comment && showing) && <Denied {...denied} />}
    {!full && (failed === "read" || failed === "readServer")
      ? <ActivityRetry action="comments" retry={thread.retry} server={failed === "readServer"} />
      : failed && !readError && !sendError && (failed !== "delete" || !data) && (!data
      ? <Retry quiet={canComment} retry={thread.retry}>{failed === "delete" ? t.camera.eraseFailed : t.saveFailed}</Retry>
      : <Feedback>{t.saveFailed}</Feedback>)}
    {readError ? <ReadFailure retry={thread.retry} /> : <div className={styles.summary} aria-busy={choice !== undefined}>
      {!full && unlocked && <button type="button" data-press="" className={styles.heart}
        aria-label={mine ? copy.retract(copy.names[mine]) : copy.give}
        aria-pressed={!!mine} disabled={loading || denied?.gone} onClick={() => react(mine ?? "heart")}>
        <span className={effect}>{mine ? emoji[mine] : <Heart size={22} strokeWidth={1.75} aria-hidden />}</span>
      </button>}
      {(unlocked || !!reactions.length) && <button ref={totalButton} disabled={!reactions.length} type="button" data-press="" className={styles.total}
        aria-label={copy.viewReactions(total)} aria-expanded={voters} aria-controls={names}
        onClick={event => layer ? layer.toggle("reactions", event.currentTarget) : setPanel(voters ? undefined : "voters")}>
        {primary && <b className={styles.first}>{counts.has(primary) && number.format(counts.get(primary)!)}</b>}
        {others.map(([kind, amount]) => <span key={kind}>{emoji[kind]}<b>{number.format(amount)}</b></span>)}
      </button>}
      {viewingComments && <span className={styles.readout} role="img" aria-label={commentLabel}>{bubble}</span>}
      <button ref={talk} type="button" data-press="" className={styles.talk} disabled={!data || (full && !unlocked)}
        aria-expanded={showing && !covered} aria-label={viewingComments ? copy.photo : commentLabel}
        onClick={toggleComments}>
        {viewingComments ? <PhotoIcon aria-hidden /> : bubble}
      </button>
      <span className="sr-only" role="status">{choice !== undefined ? t.camera.saving : copy.viewReactions(total)}</span>
    </div>}
    {!full && <div id={names} className={styles.voters} hidden={!voters} inert={!voters} data-no-swipe=""
      aria-label={voters ? copy.reactions : undefined}>
      {who}
    </div>}
    {reacted && column && <ColumnList id={names} layer={layer} column={column}>
      <h2>{copy.reactions + " · " + total}</h2>
      {who}
    </ColumnList>}
    {(showing || (full && (unlocked || (failed === "read" && !locked)))) && <Comments column={column} thread={thread} notes={data?.comments ?? []}
      open={panel === "closing" ? "closing" : showing}
      full={full} sendError={sendError} question={question} ask={ask} target={target} show={show}
      onSent={() => layer?.close(false)}>
      {full && denied && !denied.comment && <Denied {...denied} />}
      {full && (unlocked || (readError && !data && !locked)) && <div className={styles.choices}>
        {kinds.map(kind => <Button key={kind} kind="choice" aria-label={copy.names[kind]}
          aria-pressed={mine === kind} disabled={!data || denied?.gone} onClick={() => react(kind)}>
          <span className={pulse?.kind === kind ? effect : undefined}>{emoji[kind]}</span>
        </Button>)}
      </div>}
    </Comments>}
  </div>;
}
