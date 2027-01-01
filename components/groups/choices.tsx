"use client";

import Image from "next/image";
import Link from "next/link";
import { Users } from "lucide-react";
import { useSyncExternalStore } from "react";
import { photoUrl } from "@/lib/client/workouts";
import { FlipNumber } from "../ui/flip-number";
import { useText } from "../language";
import styles from "./groups.module.css";

type Choice = {
  id: string;
  name: string;
  photo?: string;
  count: number;
  activity: number[];
};

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}

function visit(person: string, id: string) {
  try {
    return Number(localStorage.getItem("visit:" + person + ":" + id)) || 0;
  } catch {
    return 0;
  }
}

export function Choices({ groups, year, person }: { groups: Choice[]; year: string; person: string }) {
  const { t: { groups: t }, locale } = useText();
  const values = useSyncExternalStore(subscribe,
    () => groups.map(group => visit(person, group.id)).join(","), () => "");
  const times = values.split(",").map(Number);
  const choices = groups.map((group, i) => ({ ...group, last: times[i] || 0 }));
  return <div className={styles.choices}>
    {choices.sort((a, b) => b.last - a.last).map(group => {
      const news = group.last && group.activity.filter(time => time > group.last).length;
      return <Link data-press="" className={styles.choice} key={group.id} href={"/g/" + group.id}>
        <span className={styles.tile}>{group.photo
          ? <Image unoptimized width={56} height={56} alt="" src={photoUrl(group.photo)} />
          : <Users aria-hidden />}</span>
        <span><strong>{group.name}</strong>
          <small>{news ? t.news(news, locale) : t.mine(year)}</small>
        </span>
        <FlipNumber value={group.count} />
      </Link>;
    })}
  </div>;
}
