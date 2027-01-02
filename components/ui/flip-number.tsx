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
  const [last, setLast] = useState(() => ({ value, changed: changedDigits(previous, value) }));
  if (last.value !== value) setLast({ value, changed: changedDigits(last.value, value) });
  const total = value.toLocaleString(locale);
  const digits = tiles ? Array.from(value.toLocaleString(locale, { useGrouping: false, minimumIntegerDigits: pad ? 2 : 1 })) : [total];
  return (
    <strong aria-live="polite" aria-label={total} className={tiles ? styles.score : undefined}>
      {digits.map((digit, index) => (
        <span aria-hidden className={styles.number} key={digits.length - index + "-" + digit}
          data-flip={tiles && last.changed.includes(digits.length - index - 1) || undefined}>
          {digit}
        </span>
      ))}
    </strong>
  );
}
