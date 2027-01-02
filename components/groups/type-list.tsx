"use client";

import { List, matches, Search } from "../ui/list";
import { Empty, Feedback } from "@/components/ui/feedback";
import Image from "next/image";
import { GripVertical, Plus } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useSaveTask } from "@/components/ui/use-save-task";
import { lostAnswer, sendSave } from "@/lib/client/workouts";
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
import { lift, type Move, reorder, settle } from "./sorting";
import styles from "./groups.module.css";

export function TypeList({ group, types, onForbidden }: { group: string; types: GroupType[]; onForbidden?: (readType?: () => string | undefined) => Promise<boolean> }) {
  const { t: labels, locale } = useText();
  const t = labels.groups;
  const { busy, start, refresh } = useSaveTask();
  const undo = useGroupUndo();
  const list = useRef<HTMLDivElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<GroupType | null>();
  const [error, setError] = useState("");
  const id = useId();
  const [query, search] = useState("");
  const [status, announce] = useState("");
  const help = useId();
  const cancel = useRef<() => void>(undefined);
  const before = useRef<Map<HTMLElement, number>>(undefined);
  const [moves, setMoves] = useState<Move[]>([]);
  if (!busy && moves.length) setMoves([]);
  const visible = moves.reduce(reorder<GroupType>, types.filter(type => type.shown || type.id === "otro"));
  const shown = useGone(visible, type => type.id);
  const order = visible.map(type => type.id).join(",");
  const saves = useRef(Promise.resolve(true));
  useLayoutEffect(() => () => cancel.current?.(), [order]);
  useLayoutEffect(() => {
    if (before.current) settle(before.current);
    before.current = undefined;
  });
  const hidden = types.filter(type => !type.shown && type.id !== "otro" && !shown.has(type));
  const name = (id: string) => typeName(id, types, labels.types);
  const long = visible.length > 8;
  const filtering = long && !!query.trim();
  const found = matches(visible.map(type => name(type.id)), filtering ? query : "");
  const number = (n: number) => n.toLocaleString(locale);

  function edit(type?: GroupType | null) {
    setError("");
    setEditing(type);
  }

  async function apply(change: TypeChange, file?: Blob) {
    const data = file ? new FormData() : undefined;
    if (file && data) data.set("photo", file);
    const result = await sendSave(() => changeType(group, change, data));
    if (result.error === "forbidden" && await onForbidden?.(() => {
      if (change.action !== "save") return;
      const value = nameField.current?.value ?? change.name;
      return value !== change.originalName ? value : undefined;
    })) return false;
    if (result.error) throw new Error(result.error);
    const type = change.action === "hide" && visible.find(item => item.id === change.id);
    const height = list.current?.querySelector<HTMLElement>(":scope > ." + styles.type)?.offsetHeight;
    if (result.undo && type) shown.remove(type, { height, text: t.hidden(name(type.id)), undo: undo(result.undo) });
    return true;
  }

  function run(change: TypeChange, file?: Blob) {
    if (busy && change.action !== "move") return;
    return start(async () => {
      if (change.action === "move" && change.index !== undefined) {
        const move = { id: change.id, index: change.index };
        setMoves(previous => [...previous, move]);
      }
      const save = saves.current.then(allowed => allowed && apply(change, file));
      saves.current = save.catch(() => true);
      try {
        if (!await save) return;
        if (change.action !== "move") edit();
        await refresh();
      } catch (reason) {
        if (change.action === "save" && lostAnswer(reason)) return setError(labels.camera.uncertain);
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
    {long && <Search id={id} query={query} search={search} />}
    <div ref={list} id={id} className={styles.sortList}>
      {!found.length && <Empty>{labels.ui.none}</Empty>}
      {shown.render((type, i) => (!filtering || found.includes(i)) && <div className={styles.type}>
        <button data-press="" onClick={() => edit(type)}>{picture(type)}<span>{name(type.id)}</span></button>
        {!filtering && type.id !== "otro" && <IconButton icon={GripVertical} className={styles.grip}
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
    <span className="sr-only" id={help}>{t.reorderHelp}</span>
    <span className="sr-only" role="status">{status}</span>
    <button data-press="" className={styles.add} onClick={() => edit(null)}><Plus aria-hidden />{t.addType}</button>
    {hidden.length > 0 && <h3>{t.unused}</h3>}
    <List page expanded names={hidden.map(type => name(type.id))}>{hidden.map(type => <div className={styles.type} key={type.id}>
      <button data-press="" className={styles.unused} aria-label={t.restore(name(type.id))} onClick={() => run({ action: "restore", id: type.id })}>
        {picture(type)}<span>{name(type.id)}</span><Plus aria-hidden />
      </button>
    </div>)}</List>
    <SheetSlot>{editing !== undefined && <TypeEditor nameField={nameField} picture={source(editing)} type={editing} title={editing ? name(editing.id) : t.addType}
      close={() => edit()} busy={busy} error={error} clearError={() => setError("")} run={run} />}</SheetSlot>
    {editing === undefined && error && <Feedback>{error}</Feedback>}
  </section>;
}
