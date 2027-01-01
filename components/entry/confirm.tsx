"use client";

import { ArrowLeft, Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "../avatar";
import { useText } from "../language";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { crop, drawCrop } from "../people/crop";
import s from "../groups/groups.module.css";
import photo from "../people/photo.module.css";

export function OpenInvitation({ id, profile }: { id: string; profile: boolean }) {
  const { t } = useText();
  const [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function open() {
      const response = await fetch("/api/me/invitations", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ id, action: profile ? "link" : "accept" }),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      location.replace(result.profile ? "/" : "/g/" + encodeURIComponent(result.group) + "?welcome=1");
    }
    open().catch(() => { if (!controller.signal.aborted) fail(true); });
    return () => controller.abort();
  }, [id, profile]);
  return <main className="brand-state" data-opening-invitation role="status">
    {failed ? <Button onClick={() => location.reload()}>{t.retry}</Button> : t.loading}
  </main>;
}

export function ConfirmProfile({ id, email, initial, picture, path, history }: {
  id: string; email: string; initial: string; picture: string | null; path: string;
  history?: { name: string; count: number };
}) {
  const { t } = useText();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial);
  const [preview, show] = useState<string>();
  const [busy, wait] = useState(false);
  const [error, report] = useState(false);

  async function select(file: File) {
    wait(true);
    report(false);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      drawCrop(canvas.getContext("2d")!, image, crop(image.naturalWidth, image.naturalHeight, 1, 0, 0));
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .92));
      if (!blob) throw new Error();
      const files = new DataTransfer();
      files.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" }));
      input.current!.files = files.files;
      show(canvas.toDataURL("image/jpeg", .92));
    } catch {
      if (input.current) input.current.value = "";
      show(undefined);
      report(true);
    } finally {
      wait(false);
      URL.revokeObjectURL(url);
    }
  }

  return <main className={s.page}>
    <form className={s.row} action="/api/auth/logout" method="post">
      <IconButton icon={ArrowLeft} label={t.back} type="submit" />
      <h1>{t.groups.profile}</h1>
    </form>
    <form className={s.stack} action="/api/me/confirm" method="post" encType="multipart/form-data">
      <button className={photo.portrait} style={{ margin: "28px auto" }} type="button" aria-label={t.gallery.change}
        disabled={busy} onClick={() => input.current?.click()}>
        <Avatar person={{ name, photo: preview ?? picture }} size={96} />
        <span><Camera size={22} strokeWidth={1.75} aria-hidden /></span>
      </button>
      <input ref={input} hidden type="file" name={preview ? "photo" : undefined} accept="image/*"
        onChange={event => { const file = event.target.files?.[0]; if (file) void select(file); }} />
      {error && <small role="alert">{t.gallery.invalid}</small>}
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value={path} />
      <label>{t.person.name}<input name="name" autoComplete="name" required maxLength={40}
        value={name} onChange={event => setName(event.target.value)} /></label>
      <small>{email}</small>
      {history && <strong>{t.person.history(history.count)}</strong>}
      <Button type="submit" disabled={busy || !name.trim()}>{t.person.enter}</Button>
      {history && <button name="reject" formNoValidate>{t.person.wrong(history.name)}</button>}
    </form>
  </main>;
}
