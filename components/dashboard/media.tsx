import Image from "next/image";
import { CircleCheck, CircleDashed } from "lucide-react";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import type { PostPhoto } from "@/lib/domain/posts";
import s from "./dashboard.module.css";

export function Media({ photo }: { photo: PostPhoto }) {
  const { t } = useText();
  if (photo.once) {
    const State = photo.opened ? CircleCheck : CircleDashed;
    return (
      <span className={s.lock}>
        <State aria-hidden size={22} strokeWidth={1.75} />
        {photo.opened ? t.dashboard.opened : t.dashboard.once}
      </span>
    );
  }
  return <Image unoptimized fill src={photoUrl(photo.id)} alt="" />;
}
