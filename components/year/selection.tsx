"use client";

import { useState, type ReactNode } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { workoutYears } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";

type Props = {
  posts: Post[];
  children: (year: string, heading: ReactNode) => ReactNode;
};

export function YearSelection({ posts, children }: Props) {
  const { today } = useGroup();
  const { t } = useText();
  const [selected, select] = useState<string>();
  const years = workoutYears(posts, today);
  const year = selected && years.includes(selected) ? selected : years[0];
  const heading = years.length === 1 ? <small>{year}</small> : (
    <select aria-label={t.gallery.year} value={year} onChange={event => select(event.target.value)}>
      {years.map(value => <option key={value}>{value}</option>)}
    </select>
  );
  return children(year, heading);
}
