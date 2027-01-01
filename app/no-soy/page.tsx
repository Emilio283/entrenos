"use client";

import { Mosaic } from "@/components/people/account-options";
import Link from "next/link";
import { useText } from "@/components/language";
import s from "@/components/people/account.module.css";

export default function Declined() {
  const { t } = useText();
  return <main className={s.page + " " + s.landing}>
    <Mosaic />
    <section>
      <header className={s.head}><h1>{t.person.declined}</h1></header>
      <p>{t.person.tellAdmin}</p>
      <Link className={s.row} href="/">{t.back}</Link>
    </section>
  </main>;
}
