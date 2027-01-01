import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { FlipNumber } from "@/components/ui/flip-number";
import type { Post } from "@/lib/domain/posts";
import type { WorkoutType } from "@/lib/domain/types";
import { standings } from "./model";
import s from "./dashboard.module.css";

export function Year({ posts }: { posts: Post[] }) {
  const { id, me, members, today } = useGroup();
  const { t, locale } = useText();
  const [type, select] = useState<WorkoutType>();
  const [expanded, expand] = useState(false);
  const year = today.slice(0, 4);
  const { rows, options, total } = standings(
    members, posts.filter(post => post.date.startsWith(year)), me.id, expanded, type,
  );
  const filters: [WorkoutType | undefined, number][] = [[undefined, total], ...options];
  const number = new Intl.NumberFormat(locale);
  return (
    <section>
      <h2>{year}</h2>
      <div className={s.race}>
        <div className={s.filters}>
          {filters.map(([key, count]) => (
            <button key={key ?? "all"} aria-pressed={type === key} onClick={() => select(key)}>
              {key ? t.types[key] : t.dashboard.all}
              <b>{number.format(count)}</b>
            </button>
          ))}
        </div>
        <div>
          <ol className={s.list} data-expanded={expanded} aria-label={type ? t.types[type] : t.dashboard.all}>
            {rows.map(({ person, count }) => (
              <li key={person.id}>
                <Link className={s.rank} data-self={person.id === me.id}
                  href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`}>
                  <Avatar person={person} size={32} />
                  <span className={s.name}>{person.name}</span>
                  <span className={s.track}>
                    <span style={{ width: `${100 * count / (rows[0].count || 1)}%` }} />
                  </span>
                  <FlipNumber value={count} />
                </Link>
              </li>
            ))}
          </ol>
          {members.length > 5 && (
            <Button kind="quiet" aria-expanded={expanded} onClick={() => expand(!expanded)}>
              {expanded ? t.dashboard.collapse : t.dashboard.expand}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
