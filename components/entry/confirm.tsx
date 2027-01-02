"use client";

import { answerInvitation } from "../bell/answer";
import { Feedback, Loading, Retry } from "@/components/ui/feedback";
import field from "@/components/ui/field.module.css";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { FirstPhoto } from "../people/change-photo";
import { useText } from "../language";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { KeyboardPage } from "../ui/keyboard-page";
import { ConfirmForm } from "./confirm-form";
import s from "../groups/groups.module.css";

export function OpenInvitation({ id, profile }: { id: string; profile: boolean }) {
  const { t } = useText();
  const [failed, fail] = useState<"inactive" | "failed">();
  useEffect(() => {
    const controller = new AbortController();
    async function open() {
      const result = await answerInvitation(id, profile ? "link" : "accept", undefined, controller.signal);
      if (controller.signal.aborted) return;
      if (result.inactive) return fail("inactive");
      if (result.profile) return location.replace("/");
      if (!result.group) throw new Error();
      location.replace("/g/" + encodeURIComponent(result.group) + "?welcome=1");
    }
    open().catch(() => { if (!controller.signal.aborted) fail("failed"); });
    return () => controller.abort();
  }, [id, profile]);
  return <main className="brand-state" data-opening-invitation>
    {failed === "inactive" ? <Feedback>{t.groups.inactive}</Feedback> : failed ? <Retry retry={() => location.reload()}>{t.failed}</Retry> : <Loading />}
  </main>;
}

export function ConfirmProfile({ id, email, initial, picture, path }: {
  id: string; email: string; initial: string; picture: string | null; path: string;
}) {
  const { t } = useText();
  const [name, setName] = useState(initial);

  return <KeyboardPage className={s.page}>
    <form className={s.row} action="/api/auth/logout" method="post">
      <IconButton icon={ArrowLeft} label={t.back} type="submit" />
      <h1>{t.groups.profile}</h1>
    </form>
    <ConfirmForm className={s.stack}>
      <div style={{ margin: "28px auto" }}>
        <FirstPhoto person={{ id, name, photo: picture }} />
      </div>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value={path} />
      <label>{t.person.name}<input className={field.field} name="name" autoComplete="name" required maxLength={40}
        value={name} onChange={event => setName(event.target.value)} /></label>
      <small>{email}</small>
      <Button type="submit" disabled={!name.trim()}>{t.person.enter}</Button>
    </ConfirmForm>
  </KeyboardPage>;
}
