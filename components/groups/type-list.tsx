"use client";

import Image from "next/image";
import { GripVertical, Plus } from "lucide-react";
import { useRefresh } from "@/components/ui/use-refresh";
import { useRef, useState, useTransition, type PointerEvent } from "react";
import { changeType } from "@/app/g/[group]/admin/type-action";
import type { TypeChange } from "@/app/g/[group]/admin/types";
import { typeName, typePicture } from "@/lib/domain/group-types";
import type { GroupType } from "@/lib/domain/types";
import { useText } from "../language";
import { useGone } from "../ui/undo";
import { IconButton } from "../ui/icon-button";
import { TypeEditor } from "./type-editor";
import bottle from "./otro.jpg";
import { useGroupUndo } from "./undo";
import styles from "./groups.module.css";

export function TypeList({ group, types }: { group: string; types: GroupType[] }) {
  const { t: labels, locale } = useText();
  const t = labels.groups;
  const refresh = useRefresh();
  const undo = useGroupUndo();
  const [editing, setEditing] = useState<GroupType | null>();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const visible = types.filter(type => type.shown || type.id === "otro");
  const shown = useGone(visible, type => type.id);
  const hidden = types.filter(type => !type.shown && type.id !== "otro" && !shown.has(type));
  const name = (id: string) => typeName(id, types, labels.types);
  const number = (n: number) => n.toLocaleString(locale);

  function edit(type?: GroupType | null) {
    setError("");
    setEditing(type);
  }

  async function apply(change: TypeChange, file?: Blob) {
    const data = file ? new FormData() : undefined;
    if (file && data) data.set("photo", file);
    const result = await changeType(group, change, data);
    if (result.error) throw new Error(result.error);
    const type = change.action === "hide" && visible.find(item => item.id === change.id);
    const height = list.current?.querySelector<HTMLElement>(":scope > ." + styles.type)?.offsetHeight;
    if (result.undo && type) shown.remove(type, { height, text: t.hidden(name(type.id)), undo: undo(result.undo) });
  }

  function run(change: TypeChange, file?: Blob) {
    if (busy) return;
    start(async () => {
      try {
        await apply(change, file);
        edit();
        await refresh();
      } catch (reason) {
        const key = reason instanceof Error ? reason.message : "";
        setError(key === "duplicateType" || key === "invalidPhoto" || key === "missing" ||
          key === "conflict" ? t[key] : t.failed);
      }
    });
  }

  function move(from: number, to: number) {
    if (from !== to && to >= 0 && to < visible.length - 1) run({ action: "move", id: visible[from].id, index: to });
  }

  function drag(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (busy || !event.isPrimary || event.button !== 0) return;
    const grip = event.currentTarget;
    const rows = Array.from(list.current!.querySelectorAll<HTMLElement>(":scope > ." + styles.type));
    const row = rows[from];
    const others = rows.filter(item => item !== row);
    const offset = event.clientY - row.getBoundingClientRect().top;
    let y = event.clientY;
    let to = from;
    let frame = 0;
    grip.setPointerCapture(event.pointerId);
    row.classList.add(styles.dragging);
    function update() {
      if (y < 36 || y > innerHeight - 36) window.scrollBy(0, y < 36 ? -8 : 8);
      row.style.translate = "";
      row.style.translate = "0 " + (y - offset - row.getBoundingClientRect().top) + "px";
      const next = others.findIndex(item => {
        const rect = item.getBoundingClientRect();
        return y < rect.top + rect.height / 2;
      });
      others[to].classList.remove(styles.target);
      to = next < 0 ? others.length - 1 : next;
      others[to].classList.add(styles.target);
      frame = requestAnimationFrame(update);
    }
    grip.onpointermove = e => { y = e.clientY; };
    grip.onlostpointercapture = () => {
      cancelAnimationFrame(frame);
      row.style.translate = "";
      row.classList.remove(styles.dragging);
      others[to].classList.remove(styles.target);
      grip.onpointermove = grip.onpointerup = grip.onlostpointercapture = null;
    };
    grip.onpointerup = () => move(from, to);
    update();
  }

  function source(type: GroupType | null) {
    return !type || (type.id === "otro" && !type.photo) ? bottle.src : typePicture(type.id, types, group);
  }

  function picture(type: GroupType) {
    return <Image src={source(type)} alt="" width={48} height={48} unoptimized />;
  }

  return <section aria-busy={busy}>
    <h2>{t.types}</h2>
    <div ref={list}>
      {shown.render(type => <div className={styles.type}>
        <button onClick={() => edit(type)}>{picture(type)}<span>{name(type.id)}</span></button>
        {type.id !== "otro" && <IconButton icon={GripVertical} className={styles.grip}
          label={t.move(name(type.id), number(visible.indexOf(type) + 1), number(visible.length - 1))}
          aria-keyshortcuts="ArrowUp ArrowDown" onPointerDown={event => drag(event, visible.indexOf(type))}
          onKeyDown={event => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            const i = visible.indexOf(type);
            move(i, i + (event.key === "ArrowUp" ? -1 : 1));
          }} />}
      </div>, styles.type)}
    </div>
    <button className={styles.add} onClick={() => edit(null)}><span><Plus aria-hidden /></span>{t.addType}</button>
    {hidden.length > 0 && <h3>{t.unused}</h3>}
    {hidden.map(type => <div className={styles.type} key={type.id}>
      <button className={styles.unused} aria-label={t.restore(name(type.id))} onClick={() => run({ action: "restore", id: type.id })}>
        {picture(type)}<span>{name(type.id)}</span><Plus aria-hidden />
      </button>
    </div>)}
    {editing !== undefined ? <TypeEditor picture={source(editing)} type={editing} title={editing ? name(editing.id) : t.addType}
      close={() => edit()} busy={busy} error={error} run={run} /> : error && <p role="alert">{error}</p>}
  </section>;
}
