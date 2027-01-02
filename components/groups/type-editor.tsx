"use client";

import field from "@/components/ui/field.module.css";
import { Feedback } from "@/components/ui/feedback";
import Image from "next/image";
import { Camera, Image as Gallery } from "lucide-react";
import { useId, useEffect, useRef, useState, type ChangeEvent, type RefObject } from "react";
import { typePhoto } from "@/lib/photo-size";
import { shrink } from "@/lib/client/image";
import { isBuiltIn } from "@/lib/domain/group-types";
import type { GroupType } from "@/lib/domain/types";
import type { TypeChange } from "@/app/g/[group]/admin/types";
import { useText } from "../language";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { LeaveButton } from "../ui/leave";
import { Sheet } from "../ui/sheet";
import styles from "./groups.module.css";

export function TypeEditor({ type, nameField, picture, title, close, run, busy, error, clearError }: {
  nameField?: RefObject<HTMLInputElement | null>;
  type: GroupType | null; picture: string; title: string; close: () => void;
  run: (change: TypeChange, photo?: Blob) => void; busy: boolean; error: string; clearError?: () => void;
}) {
  const { t: { groups: t, camera: copy } } = useText();
  const feedback = useId();
  const [name, setName] = useState(type?.name ?? "");
  const [sources, setSources] = useState(false);
  const [image, setImage] = useState<{ url: string; file: Blob }>();
  const [reading, setReading] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const requestId = useRef<string>(undefined);
  const custom = !type || !isBuiltIn(type.id);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const source = input.files?.[0];
    if (!source) return;
    input.value = "";
    clearError?.();
    setReading(true);
    setInvalid(false);
    try {
      const file = await shrink(source, typePhoto);
      setImage({ url: URL.createObjectURL(file), file });
      setSources(false);
    } catch {
      setInvalid(true);
    } finally {
      setReading(false);
    }
  }

  const dirty = name !== (type?.name ?? "") || !!image;
  return <Sheet open title={title} kind="bottom" onClose={close}>
    <form data-draft={dirty || reading || undefined} data-hold={busy || reading}
      data-leave={dirty ? name.trim() || title : undefined} className={`${styles.stack} ${styles.typeForm}`} onSubmit={event => {
      event.preventDefault();
      if (busy || reading) return;
      if (!type) requestId.current ??= crypto.randomUUID();
      run({ action: "save", id: type?.id, requestId: requestId.current, originalName: type?.name, originalPhoto: type?.photo,
        name: custom ? name : undefined }, image?.file);
    }}>
      <button data-press="" type="button" className={styles.cover} aria-label={t.picture} aria-expanded={sources}
        onClick={() => setSources(!sources)}>
        <Image src={image?.url ?? picture} alt="" fill unoptimized />
        <span><Camera aria-hidden /></span>
      </button>
      <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={select} />
      <input hidden ref={picker} type="file" accept="image/*" onChange={select} />
      {sources && <div className={styles.sources}>
        <IconButton disabled={reading} icon={Camera} label={t.take} onClick={() => camera.current?.click()} />
        <IconButton disabled={reading} icon={Gallery} label={t.choose} onClick={() => picker.current?.click()} />
      </div>}
      {custom ? <input ref={nameField} data-write-first={!type || undefined} className={field.field} aria-describedby={feedback} aria-invalid={!!error} aria-label={t.name} placeholder={t.name} maxLength={32}
        value={name} onChange={event => { clearError?.(); setName(event.target.value); }} /> : <h2>{title}</h2>}
      <Feedback reserve id={feedback}>{invalid ? t.invalidPhoto : error}</Feedback>
      <Button type="submit" busyLabel={busy ? copy.saving : undefined} disabled={reading}>{type ? t.save : t.submit}</Button>
      {type && type.id !== "otro" && <LeaveButton kind="quiet" disabled={busy}
        onClick={() => run({ action: "hide", id: type.id })}>{t.hide}</LeaveButton>}
    </form>
  </Sheet>;
}
