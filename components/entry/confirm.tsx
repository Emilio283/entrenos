"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FirstPhoto } from "../people/change-photo";
import { useText } from "../language";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { useKeyboard } from "../ui/use-keyboard";
import s from "../groups/groups.module.css";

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

export function ConfirmProfile({ id, email, initial, picture, path }: {
  id: string; email: string; initial: string; picture: string | null; path: string;
}) {
  const { t } = useText();
  const [name, setName] = useState(initial);
  const page = useRef<HTMLElement>(null);
  useKeyboard(page);

  return <main ref={page} className={s.page}>
    <form className={s.row} action="/api/auth/logout" method="post">
      <IconButton icon={ArrowLeft} label={t.back} type="submit" />
      <h1>{t.groups.profile}</h1>
    </form>
    <form className={s.stack} action="/api/me/confirm" method="post" encType="multipart/form-data">
      <div style={{ margin: "28px auto" }}>
        <FirstPhoto person={{ id, name, photo: picture }} />
      </div>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value={path} />
      <label>{t.person.name}<input name="name" autoComplete="name" required maxLength={40}
        value={name} onChange={event => setName(event.target.value)} /></label>
      <small>{email}</small>
      <Button type="submit" disabled={!name.trim()}>{t.person.enter}</Button>
    </form>
  </main>;
}
