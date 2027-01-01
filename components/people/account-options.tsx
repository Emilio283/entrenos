"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ChevronRight, ImageMinus, LogOut, Mail, UserMinus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Overlay } from "@/components/ui/overlay";
import { useOverlayBack } from "@/components/ui/track-back";
import s from "./account.module.css";

export function Heading({ title, back, children }: { title: string; back: () => void; children?: ReactNode }) {
  const { t } = useText();
  return <header className={s.head}>
    <IconButton icon={ArrowLeft} label={t.back} onClick={back} />
    <h1>{title}</h1>{children}
  </header>;
}

export function Options({ close, account, remove }: { close: () => void; account: () => void; remove: () => void }) {
  const { t } = useText();
  const { id, name, me } = useGroup();
  return <Overlay title={t.person.options} kind="menu" onClose={close}>
    <div className={s.menu}>
      <div className={s.identity}><Avatar person={me} size={44} />{me.name}</div>
      <button onClick={account}><Mail aria-hidden />{t.person.switch}</button>
      {me.photo && <button onClick={remove}><ImageMinus aria-hidden />{t.gallery.remove}</button>}
      <Link href={"/g/" + id + "/admin?view=people&leave=1"}><UserMinus aria-hidden />{t.person.leave(name)}</Link>
      <form action="/api/auth/logout" method="post"><button><LogOut aria-hidden />{t.logout}</button></form>
    </div>
  </Overlay>;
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
