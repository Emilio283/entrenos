import { EyeOff } from "lucide-react";
import { Faces } from "@/components/ui/faces";
import { useText } from "@/components/language";
import { namesOf } from "@/components/group/people";
import type { Member } from "@/lib/domain/types";
import s from "./caption.module.css";

export function Seen({ people, type, open }: { people: Member[]; type: string; open: () => void }) {
  const { t, locale } = useText();
  return <button className={s.seen} onClick={open}>
    <Faces people={people}/>
    <b>{namesOf(people, locale)}</b>
    <small>{type}</small>
    <EyeOff aria-label={t.post.seen} size={22} strokeWidth={1.75}/>
  </button>;
}
