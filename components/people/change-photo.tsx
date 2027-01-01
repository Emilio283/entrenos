"use client";

import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { shrink } from "@/lib/client/image";
import { crop } from "./crop";
import s from "./photo.module.css";

export function ChangePhoto() {
  const { me } = useGroup();
  const { t } = useText();
  const [open, show] = useState(false);
  const [busy, saving] = useState(false);
  return <>
    <button className={s.portrait} aria-label={t.gallery.change} onClick={() => show(true)}>
      <Avatar person={me} size={64} />
      <span><Camera aria-hidden size={22} strokeWidth={1.75} /></span>
    </button>
    <Sheet open={open} title={t.gallery.change} kind="full" onClose={() => !busy && show(false)}>
      {open && <Editor busy={busy} saving={saving} close={() => show(false)} />}
    </Sheet>
  </>;
}

type Props = { busy: boolean; saving: (value: boolean) => void; close: () => void };

function Editor({ busy, saving, close }: Props) {
  const { id, me } = useGroup();
  const { t } = useText();
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, pick] = useState<File>();
  const [image, load] = useState<HTMLImageElement>();
  const [error, report] = useState("");
  const [zoom, scale] = useState(1);
  const [offset, move] = useState({ x:0, y:0 });
  const drag = useRef<{x:number; y:number} | null>(null);

  useEffect(() => {
    let active = true;
    let url: string | undefined;
    async function prepare() {
      const src = file ? (url = URL.createObjectURL(await shrink(file))) : me.photo;
      if (!src || !active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      const photo = new Image();
      photo.src = src;
      await photo.decode();
      if (active) load(photo);
    }
    prepare().catch(() => active && report(t.gallery.invalid));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, me.photo, t]);

  const frame = image && crop(image.width,image.height,zoom,offset.x,offset.y);
  useEffect(() => {
    if (!image || !frame) return;
    const { left, top, size } = frame;
    canvas.current?.getContext("2d")?.drawImage(image,left,top,size,size,0,0,512,512);
  }, [image, frame]);

  function pan(x: number, y: number) {
    if (!image || !frame || busy) return;
    move({ x: (image.width-frame.size)/2-frame.left+x*frame.size,
      y: (image.height-frame.size)/2-frame.top+y*frame.size });
  }

  function select(input: HTMLInputElement) {
    const next = input.files?.[0];
    if (!next) return;
    input.value = "";
    load(undefined);
    pick(next);
    report("");
    scale(1);
    move({ x:0, y:0 });
  }

  async function save(remove = false) {
    saving(true);
    try {
      const body = remove ? null : await new Promise<Blob | null>(resolve =>
        canvas.current!.toBlob(resolve,"image/jpeg",.92));
      const params = new URLSearchParams({group:id, person:me.id});
      const result = await fetch("/api/people/photos?" + params, { method: remove ? "DELETE" : "PUT", body });
      if (!result.ok) throw new Error();
      router.refresh();
      close();
    } catch {
      report(t.saveFailed);
    } finally {
      saving(false);
    }
  }

  return <div className={s.editor}>
    <div>
      {me.photo && <IconButton label={t.gallery.remove} icon={Trash2} disabled={busy} onClick={() => save(true)} />}
      <Button disabled={!image || busy} onClick={() => save()}>{t.save}</Button>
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
      <input type="range" aria-label={t.gallery.zoom} disabled={!image || busy} min={1} max={5} step={.01}
        value={zoom} onChange={e => scale(e.target.valueAsNumber)} />
      <input hidden type="file" accept="image/*" ref={library} onChange={e => select(e.target)} />
      <IconButton label={t.gallery.pick} icon={ImagePlus} disabled={busy} onClick={() => library.current?.click()} />
    </div>
    {error && <p role="alert">{error}</p>}
  </div>;
}
