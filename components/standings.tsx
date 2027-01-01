import { Plus, UsersRound } from "lucide-react";
import type { Member, WorkoutType } from "@/lib/domain/types";
import { TYPES, type BoardWorkout as Workout } from "@/lib/data";
import { Avatar } from "./avatar";
import { dayLabel } from "./board-dates";
import { useText } from "./language";
import { TypeIcon } from "./type-icon";

export function Standings({ people, current, today, openSheet }: {
  people: Member[];
  current: Workout[];
  today: string;
  openSheet: (sheet: { person: string }) => void;
}) {
  const { t, locale } = useText();
  const ranking = people.map((person) => {
    const own = current.filter((workout) => workout.people.includes(person.id));
    return { ...person, count: own.length, last: own[0] };
  }).sort((a, b) => b.count - a.count);
  const top = ranking[0]?.count ?? 0;

  const count = (type: WorkoutType, person?: string) =>
    current.filter(
      (workout) => workout.type === type && (!person || workout.people.includes(person)),
    ).length;
  const maxCell = Math.max(
    1,
    ...TYPES.flatMap((type) => people.map((person) => count(type, person.id))),
  );

  return (
    <>
      <section className="ranking" aria-labelledby="ranking-title">
        <h2 id="ranking-title">{t.standings}</h2>
        <ol>
          {ranking.map((person) => (
            <li key={person.id} className={top > 0 && person.count === top ? "leader" : undefined}>
              <Avatar person={person} size={64} />
              <div className="who">
                <span className="name">{person.name}</span>
                <span className="last">
                  {person.last
                    ? `${t.types[person.last.type]}, ${dayLabel(person.last.date, today, t, locale)}`
                    : t.notStarted}
                </span>
                <span className="bar" aria-hidden>
                  <span style={{ width: `${top ? (person.count / top) * 100 : 0}%` }} />
                </span>
              </div>
              <span className="count" key={person.count}>
                {person.count.toLocaleString(locale)}
              </span>
              <button
                className="add"
                aria-label={t.add(person.name)}
                onClick={() => openSheet({ person: person.id })}
              >
                <Plus size={26} strokeWidth={2.5} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="by-type" aria-labelledby="types-title">
        <h2 id="types-title">{t.byType}</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">{t.type}</span>
              </th>
              {people.map((person) => (
                <th scope="col" key={person.id}>
                  <Avatar person={person} size={32} />
                  {person.name}
                </th>
              ))}
              <th scope="col" className="total">
                <UsersRound className="avatar" size={32} aria-hidden />
                {t.total}
              </th>
            </tr>
          </thead>
          <tbody>
            {TYPES.map((type) => (
              <tr key={type}>
                <th scope="row">
                  <span>
                    <TypeIcon type={type} size={18} />
                    {t.types[type]}
                  </span>
                </th>
                {people.map((person) => {
                  const n = count(type, person.id);
                  return (
                    <td key={person.id}>
                      <span
                        className={n ? "cell" : "cell zero"}
                        style={
                          n
                            ? ({ "--heat": `${20 + (n / maxCell) * 65}%` } as React.CSSProperties)
                            : undefined
                        }
                      >
                        {n.toLocaleString(locale)}
                      </span>
                    </td>
                  );
                })}
                <td className="total">{count(type).toLocaleString(locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

    </>
  );
}
