"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { photoUrl } from "@/lib/client/workouts";
import type { BuiltInType } from "@/lib/domain/types";
import { useText } from "../language";
import { FlipNumber } from "../ui/flip-number";
import styles from "./home.module.css";

const drawn: BuiltInType[] = ["gym", "kickboxing", "calistenia", "cardio", "natacion", "escalada"];

export type Shot = { id: string; by: string };
type Picture = { photo?: Shot; type: BuiltInType };

export function pictures(photos: Shot[], least: number): Picture[] {
  return Array.from({ length: Math.max(photos.length, least) }, (_, i) =>
    ({ photo: photos[i], type: drawn[i % drawn.length] }));
}

export function Shown({ picture: { photo, type }, label }: { picture: Picture; label?: string | true }) {
  const { t } = useText();
  const [failed, fail] = useState(false);
  const real = photo && !failed;
  return <>
    {real ? <Image unoptimized loading={label ? "eager" : "lazy"} width={600} height={800} alt="" src={photoUrl(photo.id)} onError={() => fail(true)} /> :
      <Image width={840} height={1100} loading={label ? "eager" : "lazy"} sizes="(min-width: 900px) 270px, 45vw" alt="" src={"/tipos/" + type + ".jpg"} />}
    {label && (!real || photo.by) && <span>{real ? photo.by : label === true ? t.types[type] : label}</span>}
  </>;
}

export function Hero({ cover, by, photos = [], count, caption, tag, title, body, children }: {
  cover?: string | null; by?: string; photos?: Shot[]; count: number; caption: string; tag?: string; title: string; body?: string; children?: ReactNode;
}) {
  const { t } = useText();
  const [turn, setTurn] = useState(0);
  const all = pictures(photos, photos.length ? 3 : drawn.length);
  return <section className={styles.lead} data-intro={!body || undefined}>
    {cover ? <div className={styles.cover}>
      <Image unoptimized loading="eager" width={260} height={260} alt="" src={cover} />
      <FlipNumber value={count} tiles pad />
    </div> : <div>
      <div className={styles.art}>
        <svg aria-hidden viewBox="0 0 348 266" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 34V6h28m284 0h28v28M4 232v28h28m284 0h28v-28" />
        </svg>
        <button type="button" aria-label={t.home.pictures} onClick={() => setTurn(turn + 1)}>
          {all.map((picture, i) => {
            const slot = (i - turn % all.length + all.length) % all.length;
            return slot < 4 && <span key={picture.photo?.id ?? picture.type} className={styles.shot} data-slot={slot}>
              <Shown picture={picture} label={by && !i ? by : true} />
            </span>;
          })}
        </button>
        <div className={styles.count}><FlipNumber value={count} tiles pad /></div>
      </div>
      <small className={styles.caption}>{caption}</small>
    </div>}
    <div className={styles.copy}>
      {tag && <span className={styles.tag}>{tag}</span>}
      <h2>{title}</h2>
      {body && <p>{body}</p>}
      {children}
    </div>
  </section>;
}
