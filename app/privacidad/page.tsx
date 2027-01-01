import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { preferences } from "@/lib/preferences";
import { text } from "@/lib/text";
import { privacy } from "@/lib/text/privacy";
import s from "./privacy.module.css";

export async function generateMetadata() {
  const { language } = await preferences();
  return { title: privacy[language].title + " · " + text[language].brand };
}

export default async function Privacy() {
  const { language } = await preferences();
  const { title, sections } = privacy[language];
  const { brand, back } = text[language];
  return <main className={s.page} lang={language}>
    <Link className={s.home} href="/" aria-label={back + " · " + brand}>
      <ArrowLeft size={20} aria-hidden /><Logo size={24} />{brand}
    </Link>
    <h1>{title}</h1>
    {sections.map(([heading, ...paragraphs]) => <section key={heading}>
      <h2>{heading}</h2>
      {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
    </section>)}
  </main>;
}
