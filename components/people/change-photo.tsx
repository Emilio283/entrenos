"use client";

import { Feedback } from "@/components/ui/feedback";
import Image from "next/image";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { Undo, type Revert } from "@/components/ui/undo";
import { useRefresh } from "@/components/ui/use-refresh";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { canSaveCrop, crop, decodeCrop, drawCrop } from "./crop";
import s from "./photo.module.css";

type Subject = { id: string; name: string; photo: string | null };
type PhotoFeedback = { onUndoFailure?: (failed: boolean) => void };

export function ChangePhoto({ onUndoFailure }: PhotoFeedback) {
  const { id, me } = useGroup();
  return <PhotoControl id={id} me={me} onUndoFailure={onUndoFailure} />;
}

export function FirstPhoto({ person }: { person: Subject }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, show] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return <>
    <PhotoControl id="" me={{ ...person, photo: preview || person.photo }} choose={body => {
      const files = new DataTransfer();
      files.items.add(new File([body], "profile.jpg", { type: "image/jpeg" }));
      input.current!.files = files.files;
      show(URL.createObjectURL(body));
    }} />
    <input ref={input} name="photo" type="file" hidden disabled={!preview} />
  </>;
}

type Control = PhotoFeedback & { id: string; me: Subject; choose?: (body: Blob) => void };

function changePhoto(group: string, person: string, body: Blob | null, headers?: HeadersInit) {
  const params = new URLSearchParams({ group, person });
  return fetch("/api/people/photos?" + params, { method: body ? "PUT" : "DELETE", body, headers }).then(result => {
    if (!result.ok) throw new Error();
  });
}

export async function undoPhotoRemoval(run: Revert, button: { current: Pick<HTMLButtonElement, "focus"> | null }) {
  await run();
  button.current?.focus({ preventScroll: true });
}

function PhotoControl({ id, me, choose, onUndoFailure }: Control) {
  const { t } = useText();
  const portrait = useRef<HTMLButtonElement>(null);
  const [revert, setRevert] = useState<{ run: Revert }>();
  const [open, show] = useState(false);
  const [busy, saving] = useState(false);
  return <>
    <div className={s.control}>
      <button ref={portrait} type="button" className={s.portrait} aria-label={t.gallery.change} onClick={() => show(true)}>
        {choose && me.photo ? <Image unoptimized width={88} height={88} src={me.photo} alt="" /> : <Avatar person={me} size={64} />}
        <span><Camera aria-hidden size={22} strokeWidth={1.75} /></span>
      </button>
      {revert && <Undo onFailureChange={onUndoFailure} undo={revert.run} close={() => setRevert(undefined)} />}
    </div>
    <Sheet open={open} anchor={portrait} title={t.gallery.change} kind="full" onClose={() => !busy && show(false)}>
      {open && <Editor id={id} me={me} choose={choose} busy={busy} saving={saving} close={() => show(false)} onRemoved={run => setRevert({ run: async () => {
        await undoPhotoRemoval(run, portrait);
        setRevert(undefined);
      } })} />}
    </Sheet>
  </>;
}

type Props = { onRemoved: (run: Revert) => void; busy: boolean; saving: (value: boolean) => void; close: () => void };

function Editor({ busy, saving, close, onRemoved, id, me, choose }: Props & Control) {
  const { t } = useText();
  const refresh = useRefresh();
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, pick] = useState<File>();
  const [preview, load] = useState<{ image: HTMLImageElement; file?: File }>();
  const image = preview?.image;
  const ready = canSaveCrop(image, file, preview?.file);
  const [error, report] = useState("");
  const [zoom, scale] = useState(1);
  const [offset, move] = useState({ x:0, y:0 });
  const drag = useRef<{x:number; y:number} | null>(null);

  const source = file ?? (choose && me.photo?.startsWith("https:") ? null : me.photo);
  useEffect(() => {
    if (!source) return;
    let active = true;
    decodeCrop(source).then(image => {
      if (!active) return;
      load({ image, file });
      scale(1);
      move({ x:0, y:0 });
    }).catch(() => active && report(t.gallery.invalid));
    return () => { active = false; };
  }, [source, file, t.gallery.invalid]);

  const frame = image && crop(image.width,image.height,zoom,offset.x,offset.y);
  useLayoutEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (image && frame && context) drawCrop(context, image, frame);
  }, [image, frame]);

  function pan(x: number, y: number) {
    if (!ready || !image || !frame || busy) return;
    move({ x: (image.width-frame.size)/2-frame.left+x*frame.size,
      y: (image.height-frame.size)/2-frame.top+y*frame.size });
  }

  function select(input: HTMLInputElement) {
    const next = input.files?.[0];
    if (!next) return;
    input.value = "";
    pick(next);
    report("");
  }

  async function save(remove = false) {
    if (!remove && !ready) return;
    saving(true);
    try {
      const body = remove ? null : await new Promise<Blob | null>(resolve =>
        canvas.current!.toBlob(resolve,"image/jpeg",.92));
      if (choose && body) {
        choose(body);
        close();
        return;
      }
      if (!remove && !body) throw new Error();
      const old = remove && me.photo ? await fetch(me.photo + "?undo=1").then(result => {
        if (!result.ok) throw new Error();
        return result.blob();
      }) : null;
      await changePhoto(id, me.id, body);
      if (old) onRemoved(async () => {
        await changePhoto(id, me.id, new Blob([old], { type: "image/jpeg" }), { "If-None-Match": "*" });
        await refresh();
      });
      refresh();
      close();
    } catch {
      report(t.saveFailed);
    } finally {
      saving(false);
    }
  }

  const dirty = !!preview?.file || zoom !== 1 || (image && frame &&
    (frame.left !== (image.width - frame.size) / 2 || frame.top !== (image.height - frame.size) / 2));
  return <div className={s.editor} data-draft={dirty || undefined} data-hold={busy}
    data-leave={dirty ? t.gallery.change : undefined}>
    <Feedback reserve>{error}</Feedback>
    <div>
      {!choose && me.photo && <IconButton label={t.gallery.remove} icon={Trash2} disabled={busy} onClick={() => save(true)} />}
      <Button busyLabel={busy ? t.camera.saving : undefined} disabled={!ready} onClick={() => save()}>{t.save}</Button>
    </div>
    <div className={s.square}>
      <canvas ref={canvas} width={512} height={512} hidden={!image} tabIndex={0} aria-label={t.gallery.move}
        onKeyDown={e => {
          const x = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
          const y = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
          if (x || y) { e.preventDefault(); pan(x/40,y/40); }
        }}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x:e.clientX, y:e.clientY };
        }}
        onPointerMove={e => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const width = e.currentTarget.clientWidth;
          pan((e.clientX-drag.current.x)/width,(e.clientY-drag.current.y)/width);
          drag.current = { x:e.clientX, y:e.clientY };
        }}
        onLostPointerCapture={() => drag.current = null} />
      {!image && <Avatar person={{...me, photo:null}} size={64} />}
    </div>
    <div>
      <IconButton label={t.gallery.take} icon={Camera} disabled={busy} onClick={() => camera.current?.click()} />
      <input hidden type="file" accept="image/*" capture="user" ref={camera} onChange={e => select(e.target)} />
      <input type="range" aria-label={t.gallery.zoom} disabled={!ready || busy} min={1} max={5} step={.01}
        value={zoom} onChange={e => scale(e.target.valueAsNumber)} />
      <input hidden type="file" accept="image/*" ref={library} onChange={e => select(e.target)} />
      <IconButton label={t.gallery.pick} icon={ImagePlus} disabled={busy} onClick={() => library.current?.click()} />
    </div>
  </div>;
}
