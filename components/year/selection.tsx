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
  const [selected, select] = useState<string>();
  const years = workoutYears(posts, today);
  const year = selected && years.includes(selected) ? selected : years[0];
  return children(year, <YearPicker year={year} years={years} select={select} />);
}

export function YearPicker({ year, years, select }: {
  year: string; years: string[]; select: (year: string) => void;
}) {
  const { t } = useText();
  if (years.length === 1) return year;
  return <select aria-label={t.gallery.year} value={year} onChange={event => select(event.target.value)}>
    {years.map(value => <option key={value}>{value}</option>)}
  </select>;
}
