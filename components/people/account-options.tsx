"use client";

import Image from "next/image";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { useLeave } from "@/components/ui/leave";
import { Overlay } from "@/components/ui/overlay";
import { useOverlayBack } from "@/components/ui/track-back";
import s from "./account.module.css";

export function Heading({ title, back, children }: { title: string; back: () => void; children?: ReactNode }) {
  const { t } = useText();
  const leave = useLeave();
  return <header className={s.head}>
    <IconButton data-editor-back="" icon={ArrowLeft} label={t.back} onClick={() => leave(back)} />
    <h1>{title}</h1>{children}
  </header>;
}

export function LoginOptions({ email, back, verify }: { email: string; back: () => void; verify?: boolean }) {
  const { id } = useGroup();
  const { t: { person: copy } } = useText();
  const [step, select] = useState<"switch" | "access" | "current">("switch");
  const previous = () => select("switch");
  useOverlayBack(previous, step !== "switch");
  if (verify || step === "current") return <div className={s.page + " " + s.solo}>
    <Heading title={verify ? copy.nextEmail : copy.current} back={verify ? back : previous} />
    <p>{verify ? copy.verifyNew : copy.verify}</p>
    <form method="post" action="/api/auth/google">
      <input type="hidden" name="group" value={id} />
      {verify && <input type="hidden" name="new" value="1" />}
      <Button type="submit" className={s.primary}>{verify ? copy.nextEmail : email}</Button>
    </form>
  </div>;
  return <div className={s.page + " " + s.landing}>
    <Mosaic />
    <section>
      <Heading title={copy[step]} back={step === "switch" ? back : previous} />
      {step === "access" ? <>
        <p>{copy.recovery}</p>
        <p>{copy.restrictions}</p>
      </> : <>
        <p>{email}</p>
        <form action="/api/auth/google"><Button type="submit" className={s.primary}>{copy.use}</Button></form>
        <button className={s.row} onClick={() => select("current")}>{copy.loginEmail}<ChevronRight aria-hidden /></button>
        <button className={s.row} onClick={() => select("access")}>{copy.access}<ChevronRight aria-hidden /></button>
      </>}
    </section>
  </div>;
}

export function Mosaic() {
  return <div className={s.mosaic} aria-hidden>
      {["gym", "natacion", "escalada"].map(type =>
        <Image key={type} src={"/tipos/" + type + ".jpg"} alt="" width={840} height={1100} />)}
    </div>;
}

export function Recovery() {
  const [open, show] = useState(false);
  const { t: { person: copy } } = useText();
  return <>
    <button className={s.recovery} onClick={() => show(true)}>{copy.access}<ChevronRight aria-hidden /></button>
    {open && <Overlay title={copy.access} kind="full" onClose={() => show(false)}>
      <div className={s.page + " " + s.landing}>
        <Mosaic />
        <section>
          <Heading title={copy.access} back={() => show(false)} />
          <p>{copy.recovery}</p>
          <p>{copy.restrictions}</p>
        </section>
      </div>
    </Overlay>}
  </>;
}
