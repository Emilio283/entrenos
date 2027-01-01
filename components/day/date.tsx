import { useSyncExternalStore } from "react";
import { workoutTime } from "./dates";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { addDays } from "@/lib/data";
import styles from "./day.module.css";

export function FreshDot() {
  const { t } = useText();
  return <span className={styles.dot}><span className="sr-only">{t.day.fresh} </span></span>;
}

const subscribe = () => () => {};
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function useDates(timeZone?: string) {
  const { today, timeZone: groupZone } = useGroup();
  const { t, locale } = useText();
  const zone = useSyncExternalStore(subscribe, browserZone, () => timeZone ?? groupZone);
  const clock = workoutTime(locale, zone);
  const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return {
    time: (at: string) => clock.format(new Date(at)),
    stamp: (day: string) => day === today ? t.today : day === addDays(today, -1) ? t.yesterday
      : short.format(new Date(day)),
  };
}

type Props = { date: string; select: (day: string) => void; compact?: boolean };

export function DayNavigation({ date, select, compact }: Props) {
  const { today, id } = useGroup();
  const { t, locale } = useText();
  const heading = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "long", timeZone: "UTC",
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  }).format(new Date(date));
  const label = <>{date === today && <>{t.today} · </>}{heading}</>;
  return (
    <div className={styles.date}>
      <IconButton icon={ChevronLeft} label={t.day.previous} disabled={date <= "2026-01-01"}
        onClick={() => select(addDays(date, -1))} />
      <h2 aria-live="polite">
        {compact ? <Link href={`/g/${encodeURIComponent(id)}/hoy?date=${date}`}>
          <span className="sr-only">{t.day.title} · </span>{label}
        </Link> : label}
      </h2>
      <IconButton icon={ChevronRight} label={t.day.next} disabled={date >= today}
        onClick={() => select(addDays(date, 1))} />
    </div>
  );
}
