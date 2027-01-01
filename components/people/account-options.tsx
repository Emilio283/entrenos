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

export function LoginOptions({ email, back }: { email: string; back: () => void }) {
  const { t: { person: copy } } = useText();
  const [step, select] = useState<"switch" | "access" | "current">("switch");
  const previous = () => select("switch");
  if (step === "current") return <div className={s.page + " " + s.solo}>
    <Heading title={copy.current} back={previous} />
    <p>{copy.verify}</p>
    <form method="post" action="/api/auth/google">
      <Button type="submit" className={s.primary}>{email}</Button>
    </form>
  </div>;
  return <div className={s.page + " " + s.landing}>
    <div className={s.mosaic} aria-hidden>
      {["gym", "natacion", "escalada"].map(type =>
        <Image key={type} src={"/tipos/" + type + ".jpg"} alt="" width={840} height={1100} />)}
    </div>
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
