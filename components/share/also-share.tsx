"use client";

import { Retry } from "@/components/ui/feedback";
import { List } from "@/components/ui/list";
import { namesOf } from "@/lib/text/names";
import { Minus, Plus } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { keepsAccess, receipt, type destinations } from "@/lib/domain/share";
import styles from "./also-share.module.css";

type Data = { source: string; rows: ReturnType<typeof destinations> };

async function load(group: string, post: string, init: RequestInit): Promise<Data> {
  const path = "/api/groups/"+encodeURIComponent(group)+"/workouts/"+encodeURIComponent(post)+"/shares";
  const response = await fetch(path, init);
  if (!response.ok) throw response;
  return response.json();
}

async function reload(sources: string[], post: string, signal?: AbortSignal) {
  for (const source of sources) {
    try {
      return await load(source, post, { signal });
    } catch (error) {
      if (!(error instanceof Response) || error.status !== 403) throw error;
    }
  }
  throw new Error();
}

export async function changeDestination(origin: string, post: string, sources: string[], target: string, on: boolean) {
  try {
    return await load(sources[0], post, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, on, origin }),
    });
  } catch (error) {
    const current = await reload(sources, post);
    if (current.rows.find(row => row.id === target)?.shared !== on) throw error;
    return current;
  }
}

type Props = {
  postId: string;
  onChange?: (row: ReturnType<typeof receipt>) => void;
  changes?: Record<string, boolean>;
  stage?: (changes: Record<string, boolean>) => void;
};

export function AlsoShare(props: Props) {
  const { id } = useGroup();
  return <Rows key={JSON.stringify([id, props.postId])} group={id} {...props} />;
}

function Rows({ group, postId, onChange, changes, stage }: Props & { group: string }) {
  const { t, locale } = useText();
  const [data, setData] = useState<Data>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  function sources() {
    return data ? [data.source, ...data.rows.filter(row => row.shared && row.id !== data.source).map(row => row.id)] : [group];
  }

  const currentSources = useEffectEvent(sources);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    reload(currentSources(), postId, signal).then(result => {
      if (signal.aborted) return;
      setData(result);
      setFailed(false);
      if (attempt || result.source !== group) onChange?.(receipt(result));
    }).catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [group, postId, attempt, onChange]);

  async function toggle(target: string, on: boolean) {
    if (!data || busy) return;
    if (stage) {
      const next = { ...changes, [target]: on };
      if (data.rows.find(row => row.id === target)?.shared === on) delete next[target];
      stage(next);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      const result = await changeDestination(group, postId, sources(), target, on);
      setData(result);
      onChange?.(receipt(result));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const retry = () => {
    setFailed(false);
    setAttempt(value => value + 1);
  };
  if (!data) return failed ? <Retry quiet retry={retry} message={t.share.loadFailed} /> : null;
  if (stage && data.rows.length < 2) return null;
  const rows = data.rows.map(row => {
    const shared = changes?.[row.id] ?? row.shared;
    return { ...row, shared, count: row.count + Number(shared) - Number(row.shared) };
  });
  const active = rows.filter(row => row.shared).map(row => row.id);
  const copy = t.share;
  return (
    <section className={styles.groups} aria-busy={busy} data-hold={busy} aria-label={copy.also}>
      <List page={!stage} names={rows.map(row => row.name)} selected={rows.map(row => row.shared)}>{rows.map(({ id, name, others, showNames, count, shared, required }) => {
        const locked = shared && (active.length === 1 || !keepsAccess(required, new Set(active.filter(group => group !== id))));
        const label = locked ? active.length === 1 ? copy.locked : copy.required : shared ? copy.remove : copy.add;
        const Icon = shared ? Minus : Plus;
        return (
          <div key={id} className={styles.row}>
            <div>
              <b>{name}</b>
              {showNames && <small>{namesOf(others.map(name => ({ name })), locale)}</small>}
            </div>
            <b aria-live="polite"><span key={count}>{count.toLocaleString(locale)}</span></b>
            <button data-press="" type="button" className={styles.action} disabled={locked} aria-disabled={busy || locked} title={label}
              aria-label={label+" · "+name} aria-pressed={shared} onClick={() => toggle(id, !shared)}>
              <Icon size={22} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        );
      })}</List>
      {failed && <Retry quiet retry={retry}>{t.saveFailed}</Retry>}
    </section>
  );
}
