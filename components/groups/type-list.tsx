"use client";

import Image from "next/image";
import { GripVertical, Plus } from "lucide-react";
import { useId, useLayoutEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRefresh } from "@/components/ui/use-refresh";
import { changeType } from "@/app/g/[group]/admin/type-action";
import type { TypeChange } from "@/app/g/[group]/admin/types";
import { typeName, typePicture } from "@/lib/domain/group-types";
import type { GroupType } from "@/lib/domain/types";
import { useText } from "../language";
import { IconButton } from "../ui/icon-button";
import { SheetSlot } from "../ui/sheet";
import { TypeEditor } from "./type-editor";
import bottle from "./otro.jpg";
import { useGroupUndo } from "./undo";
import { useGone } from "../ui/undo";
import { lift, reorder, settle } from "./sorting";
import styles from "./groups.module.css";

export function TypeList({ group, types }: { group: string; types: GroupType[] }) {
  const { t: labels, locale } = useText();
  const t = labels.groups;
  const refresh = useRefresh();
  const undo = useGroupUndo();
  const list = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<GroupType | null>();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [status, announce] = useState("");
  const help = useId();
  const cancel = useRef<() => void>(undefined);
  const before = useRef<Map<HTMLElement, number>>(undefined);
  const [visible, move] = useOptimistic(types.filter(type => type.shown || type.id === "otro"), reorder<GroupType>);
  const shown = useGone(visible, type => type.id);
  const order = visible.map(type => type.id).join(",");
  const saves = useRef(Promise.resolve());
  useLayoutEffect(() => () => cancel.current?.(), [order]);
  useLayoutEffect(() => {
    if (before.current) settle(before.current);
    before.current = undefined;
  });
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
    if (busy && change.action !== "move") return;
    start(async () => {
      if (change.action === "move" && change.index !== undefined) move({ id: change.id, index: change.index });
      const save = saves.current.then(() => apply(change, file));
      saves.current = save.catch(() => {});
      try {
        await save;
        if (change.action !== "move") edit();
        await refresh();
      } catch (reason) {
        const key = reason instanceof Error ? reason.message : "";
        setError(key === "duplicateType" || key === "invalidPhoto" || key === "missing" ||
          key === "conflict" ? t[key] : t.failed);
      }
    });
  }

  function pick(grip: HTMLButtonElement, from: number, pointer?: PointerEvent) {
    if (cancel.current || (pointer && (!pointer.isPrimary || pointer.button))) return;
    pointer?.preventDefault();
    setError("");
    const id = visible[from].id;
    const message = (to: number) => t.move(name(id), number(to + 1), number(visible.length - 1));
    cancel.current = lift(grip, to => announce(message(to)), (index, positions) => {
      cancel.current = undefined;
      if (!grip.isConnected) return;
      announce(message(index));
      if (index === from) return settle(positions);
      before.current = positions;
      run({ action: "move", id, index });
    }, pointer);
  }

  function source(type: GroupType | null) {
    return !type || (type.id === "otro" && !type.photo) ? bottle.src : typePicture(type.id, types, group);
  }

  function picture(type: GroupType) {
    return <Image src={source(type)} alt="" width={42} height={42} unoptimized />;
  }

  return <section aria-busy={busy}>
    <h2>{t.types}</h2>
    <div ref={list} className={styles.sortList}>
      {shown.render((type, i) => <div className={styles.type}>
        <button data-press="" onClick={() => edit(type)}>{picture(type)}<span>{name(type.id)}</span></button>
        {type.id !== "otro" && <IconButton icon={GripVertical} className={styles.grip}
          label={t.move(name(type.id), number(i + 1), number(visible.length - 1))}
          aria-describedby={help} aria-pressed={false} aria-keyshortcuts="Space Enter ArrowUp ArrowDown Escape"
          onPointerDown={event => pick(event.currentTarget, i, event.nativeEvent)}
          onKeyDown={event => {
            if (event.key !== " " && event.key !== "Enter") return;
            event.preventDefault();
            if (!event.repeat) pick(event.currentTarget, i);
          }} />}
      </div>, styles.type)}
    </div>
    <span className="sr-only" id={help}>{locale.startsWith("es")
      ? "Espacio para levantar o soltar, flechas para mover, Escape para cancelar."
      : "Space to pick up or drop, arrows to move, Escape to cancel."}</span>
    <span className="sr-only" role="status">{status}</span>
    <button data-press="" className={styles.add} onClick={() => edit(null)}><Plus aria-hidden />{t.addType}</button>
    {hidden.length > 0 && <h3>{t.unused}</h3>}
    {hidden.map(type => <div className={styles.type} key={type.id}>
      <button data-press="" className={styles.unused} aria-label={t.restore(name(type.id))} onClick={() => run({ action: "restore", id: type.id })}>
        {picture(type)}<span>{name(type.id)}</span><Plus aria-hidden />
      </button>
    </div>)}
    <SheetSlot>{editing !== undefined && <TypeEditor picture={source(editing)} type={editing} title={editing ? name(editing.id) : t.addType}
      close={() => edit()} busy={busy} error={error} run={run} />}</SheetSlot>
    {editing === undefined && error && <p role="alert">{error}</p>}
  </section>;
}
