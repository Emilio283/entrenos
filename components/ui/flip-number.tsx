"use client";

import { useState } from "react";
import { useText } from "@/components/language";
import styles from "./controls.module.css";

export function changedDigits(previous: number, value: number) {
  if (value !== previous + 1) return [];
  const before = String(previous);
  return Array.from(String(value)).reverse().flatMap((digit, place) =>
    digit === before.at(-1 - place) ? [] : [place]);
}

export function FlipNumber({ value, tiles = false, previous = value, pad = false }: {
  value: number; tiles?: boolean; previous?: number; pad?: boolean;
}) {
  const { locale } = useText();
  const [last, setLast] = useState({ value, before: previous });
  if (last.value !== value) setLast({ value, before: last.value });
  const changed = tiles ? changedDigits(last.before, value) : [];
  const total = value.toLocaleString(locale);
  const digits = tiles ? Array.from(value.toLocaleString(locale, { useGrouping: false, minimumIntegerDigits: pad ? 2 : 1 })) : [total];
  return (
    <strong aria-live="polite" aria-label={total} className={tiles ? styles.score : undefined}>
      {digits.map((digit, index) => {
        const place = digits.length - index - 1;
        const old = changed.includes(place) ? String(last.before).at(-1 - place) ?? "0" : undefined;
        return <span aria-hidden className={styles.number} key={place + "-" + digit} data-flip={old && true}>
          {digit}
          {old && <><i>{old}</i><i>{old}</i><i>{digit}</i></>}
        </span>;
      })}
    </strong>
  );
}
